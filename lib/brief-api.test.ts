import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/brief/route";

const reply = (payload: unknown, status = 200) => async () =>
  status === 200
    ? Response.json({
        usage: { input_tokens: 90, output_tokens: 60 },
        output: [{ content: [{ type: "output_text", text: JSON.stringify(payload) }] }],
      })
    : Response.json({ error: { message: "provider detail test-only-secret" } }, { status });
const ask = (description: string) =>
  POST(
    new Request("http://localhost/api/brief", {
      method: "POST",
      body: JSON.stringify({ description }),
    }),
  );
async function withModel(model: () => Promise<Response>, run: () => Promise<void>) {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch,
    oldInfo = console.info;
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    globalThis.fetch = model as typeof fetch;
    console.info = () => {};
    await run();
  } finally {
    globalThis.fetch = oldFetch;
    console.info = oldInfo;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
}

test("a description becomes a validated title-and-goal sheet for review", async () => {
  const proposed = {
    title: "Glycerol purification",
    brief: {
      mission: "Purify crude glycerol to pharmaceutical grade.",
      inputs: ["crude glycerol"],
      outputs: ["USP glycerol", "methanol"],
      goals: [{ metric: "purity", target: "99.5 wt% glycerol" }],
    },
  };
  await withModel(reply(proposed), async () => {
    const r = await ask("Purify crude glycerol to 99.5% for pharma, recover methanol.");
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), proposed);
  });
});

test("model output that does not match the sheet is rejected, not shown", async () => {
  await withModel(
    reply({ title: "x", brief: { goals: [{ metric: "profit", target: "lots" }] } }),
    async () => {
      const r = await ask("Make money");
      assert.equal(r.status, 400);
      assert.match((await r.json()).error, /could not be used/);
    },
  );
  await withModel(reply({ title: "x", brief: {}, design: "invented" }), async () => {
    assert.equal((await ask("Anything")).status, 400);
  });
});

test("provider errors never expose the key or provider messages", async () => {
  await withModel(reply(null, 401), async () => {
    const r = await ask("Purify glycerol");
    assert.equal(r.status, 503);
    const text = await r.text();
    assert.match(text, /rejected the configured API key/);
    assert.ok(!text.includes("test-only-secret"));
  });
});

test("empty descriptions and a missing key are explained", async () => {
  await withModel(reply({}), async () => {
    assert.equal((await ask("   ")).status, 400);
  });
  const oldKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const r = await ask("Purify glycerol");
    assert.equal(r.status, 503);
    assert.match((await r.json()).error, /fill in the fields yourself/);
  } finally {
    if (oldKey !== undefined) process.env.OPENAI_API_KEY = oldKey;
  }
});
