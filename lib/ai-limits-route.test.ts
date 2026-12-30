import { test } from "node:test";
import assert from "node:assert/strict";

// The shared limiter reads its configuration when the route module loads.
process.env.PRESIM_AI_REQUESTS_PER_CLIENT = "1";

test("the interpret route stops a client over the limit before calling the model", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch,
    oldInfo = console.info;
  let calls = 0;
  const logged: string[] = [];
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    console.info = (line: string) => void logged.push(line);
    globalThis.fetch = async () => {
      calls++;
      return Response.json({
        usage: { input_tokens: 200, output_tokens: 40 },
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ action: { type: "add", kind: "Mixer", name: "Blend" } }),
              },
            ],
          },
        ],
      });
    };
    const { POST } = await import("../app/api/interpret/route");
    const request = () =>
      POST(
        new Request("http://localhost/api/interpret", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.7" },
          body: JSON.stringify({
            request: "Add a mixer named Blend",
            project: { schemaVersion: 2, name: "Test", blocks: [], streams: [] },
          }),
        }),
      );
    assert.equal((await request()).status, 200);
    const limited = await request();
    assert.equal(limited.status, 429);
    assert.match((await limited.json()).error, /Too many AI requests/);
    assert.equal(calls, 1, "the second request never reached the model");
    assert.match(logged.join("\n"), /route=interpret .*input_tokens=200 output_tokens=40/);
    assert.ok(!logged.join("\n").includes("198.51.100.7"), "addresses are not logged");
  } finally {
    globalThis.fetch = oldFetch;
    console.info = oldInfo;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
