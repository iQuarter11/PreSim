import { createHash } from "node:crypto";
/**
 * Request limits and usage tracking for the AI routes. Counts are kept in
 * this server process's memory: suitable for a single Node server. A public
 * deployment with several instances needs a shared store instead.
 */
export type LimitConfig = {
  perClient: number;
  perClientWindowMs: number;
  perDay: number;
};
export type Usage = { input_tokens?: number; output_tokens?: number };
export function limitConfigFromEnv(env: Record<string, string | undefined>): LimitConfig {
  const positive = (value: string | undefined, fallback: number) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : fallback;
  };
  return {
    perClient: positive(env.PRESIM_AI_REQUESTS_PER_CLIENT, 20),
    perClientWindowMs: positive(env.PRESIM_AI_CLIENT_WINDOW_MINUTES, 10) * 60_000,
    perDay: positive(env.PRESIM_AI_REQUESTS_PER_DAY, 300),
  };
}
/** A short one-way hash, so usage logs do not store client addresses. */
export function clientKey(req: Request) {
  const address =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  return createHash("sha256").update(address).digest("hex").slice(0, 12);
}
export function createAILimiter(config: LimitConfig) {
  const recent = new Map<string, number[]>();
  let day = "";
  let today = 0;
  const totals = { requests: 0, rejected: 0, inputTokens: 0, outputTokens: 0 };
  return {
    /** Counts the request if allowed; otherwise says when to retry. */
    check(client: string, now = Date.now()) {
      const date = new Date(now).toISOString().slice(0, 10);
      if (date !== day) {
        day = date;
        today = 0;
      }
      const times = (recent.get(client) ?? []).filter(
        (t) => now - t < config.perClientWindowMs,
      );
      if (today >= config.perDay) {
        totals.rejected++;
        const midnight = Date.parse(`${date}T00:00:00.000Z`) + 86_400_000;
        return { ok: false as const, scope: "daily" as const, retryAfterSeconds: Math.ceil((midnight - now) / 1000) };
      }
      if (times.length >= config.perClient) {
        totals.rejected++;
        recent.set(client, times);
        return {
          ok: false as const,
          scope: "client" as const,
          retryAfterSeconds: Math.ceil((times[0] + config.perClientWindowMs - now) / 1000),
        };
      }
      times.push(now);
      recent.set(client, times);
      today++;
      totals.requests++;
      return { ok: true as const };
    },
    /** Adds the token counts the model provider reported for one request. */
    record(route: string, client: string, usage: Usage | undefined) {
      totals.inputTokens += usage?.input_tokens ?? 0;
      totals.outputTokens += usage?.output_tokens ?? 0;
      console.info(
        `[ai-usage] route=${route} client=${client} input_tokens=${usage?.input_tokens ?? 0} output_tokens=${usage?.output_tokens ?? 0} requests_today=${today}`,
      );
    },
    usage() {
      return { ...totals, today, day };
    },
  };
}
export type AILimiter = ReturnType<typeof createAILimiter>;
/** Shared by the AI routes in this server process. */
export const aiLimiter = createAILimiter(limitConfigFromEnv(process.env));
export function limitedResponse(
  result: { scope: "daily" | "client"; retryAfterSeconds: number },
  extra: Record<string, unknown> = {},
) {
  const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
  return Response.json(
    {
      error:
        result.scope === "daily"
          ? "The daily limit for AI requests on this server has been reached. Manual editing and calculations still work."
          : `Too many AI requests. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}. Manual editing and calculations still work.`,
      ...extra,
    },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}
