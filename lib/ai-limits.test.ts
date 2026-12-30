import test from "node:test";
import assert from "node:assert/strict";
import { clientKey, createAILimiter, limitConfigFromEnv, limitedResponse } from "./ai-limits";

const config = { perClient: 2, perClientWindowMs: 60_000, perDay: 3 };
const day = Date.parse("2026-12-30T12:00:00Z");

test("each client is limited within its window, then allowed again", () => {
  const limiter = createAILimiter(config);
  assert.equal(limiter.check("a", day).ok, true);
  assert.equal(limiter.check("a", day + 1000).ok, true);
  const blocked = limiter.check("a", day + 2000);
  assert.equal(blocked.ok, false);
  assert.ok(!blocked.ok && blocked.scope === "client" && blocked.retryAfterSeconds === 58);
  assert.equal(limiter.check("b", day + 2000).ok, true, "other clients unaffected");
  assert.equal(limiter.check("a", day + 61_000).ok, false, "daily cap of 3 reached");
});

test("the daily cap applies across clients and resets the next day", () => {
  const limiter = createAILimiter({ ...config, perClient: 10 });
  for (const c of ["a", "b", "c"]) assert.equal(limiter.check(c, day).ok, true);
  const blocked = limiter.check("d", day);
  assert.ok(!blocked.ok && blocked.scope === "daily");
  assert.equal(blocked.retryAfterSeconds, 12 * 3600);
  assert.equal(limiter.check("d", day + 86_400_000).ok, true);
});

test("usage totals add up reported tokens and count rejections", () => {
  const limiter = createAILimiter({ ...config, perClient: 1 });
  const log = console.info;
  const lines: string[] = [];
  console.info = (line: string) => void lines.push(line);
  try {
    limiter.check("a", day);
    limiter.record("interpret", "a", { input_tokens: 120, output_tokens: 30 });
    limiter.record("guidance", "a", undefined);
    limiter.check("a", day);
  } finally {
    console.info = log;
  }
  const usage = limiter.usage();
  assert.deepEqual(
    [usage.requests, usage.rejected, usage.inputTokens, usage.outputTokens],
    [1, 1, 120, 30],
  );
  assert.match(lines[0], /route=interpret client=a input_tokens=120 output_tokens=30/);
});

test("configuration comes from the environment with safe defaults", () => {
  assert.deepEqual(limitConfigFromEnv({}), { perClient: 20, perClientWindowMs: 600_000, perDay: 300 });
  assert.deepEqual(
    limitConfigFromEnv({ PRESIM_AI_REQUESTS_PER_CLIENT: "5", PRESIM_AI_CLIENT_WINDOW_MINUTES: "1", PRESIM_AI_REQUESTS_PER_DAY: "-3" }),
    { perClient: 5, perClientWindowMs: 60_000, perDay: 300 },
  );
});

test("client keys are hashed, not stored as addresses", () => {
  const key = clientKey(new Request("http://x", { headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" } }));
  assert.match(key, /^[0-9a-f]{12}$/);
  assert.notEqual(key, "203.0.113.9");
  assert.equal(key, clientKey(new Request("http://x", { headers: { "x-forwarded-for": "203.0.113.9" } })));
});

test("a limited response is a 429 with Retry-After and a plain message", async () => {
  const r = limitedResponse({ scope: "client", retryAfterSeconds: 90 });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Retry-After"), "90");
  assert.match((await r.json()).error, /about 2 minutes/);
});
