import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/interpret/route";
test("quota errors explain billing without returning provider messages or credentials", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    globalThis.fetch = async () =>
      Response.json(
        {
          error: {
            code: "credit_balance_exhausted",
            type: "insufficient_quota",
            message: "provider detail with test-only-secret",
          },
        },
        { status: 429 },
      );
    const response = await POST(
      new Request("http://localhost/api/interpret", {
        method: "POST",
        body: JSON.stringify({
          request: "Add a mixer",
          project: { schemaVersion: 2, name: "Test", blocks: [], streams: [] },
        }),
      }),
    );
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.match(body, /credits are exhausted/);
    assert.ok(!body.includes("test-only-secret"));
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
test("JSON-mode requests include JSON in input and return a validated action", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.text.format.type, "json_object");
      assert.match(body.input, /json/i);
      assert.ok(!body.input.includes("test-only-secret"));
      return Response.json({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  action: { type: "add", kind: "Mixer", name: "Blend" },
                }),
              },
            ],
          },
        ],
      });
    };
    const response = await POST(
      new Request("http://localhost/api/interpret", {
        method: "POST",
        body: JSON.stringify({
          request: "Add a Mixer named Blend",
          project: { schemaVersion: 2, name: "Test", blocks: [], streams: [] },
        }),
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      action: { type: "add", kind: "Mixer", name: "Blend" },
    });
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});

test("empty or whitespace requests are rejected before AI can invent an empty feed", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      throw Error("AI should not be called");
    };
    for (const request of ["", "   ", "\n"]) {
      const response = await POST(
        new Request("http://localhost/api/interpret", {
          method: "POST",
          body: JSON.stringify({
            request,
            project: {
              schemaVersion: 2,
              name: "Test",
              blocks: [],
              streams: [],
            },
          }),
        }),
      );
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /Describe a process change/);
    }
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});

test("AI feed specifications survive interpretation and preview without losing explicit values", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  const request =
    "Add a feed at 100 kg/h containing 80% glycerol, 10% water, and 10% methanol by mass.";
  const action = {
    type: "add",
    kind: "Feed",
    name: "Feed 1",
    spec: {
      basis: "kg/h",
      total: 100,
      composition: { glycerol: 0.8, water: 0.1, methanol: 0.1 },
    },
  };
  try {
    process.env.OPENAI_API_KEY = "test-only-secret";
    globalThis.fetch = async (_url, init) => {
      const sent = JSON.parse(String(init?.body));
      assert.equal(
        JSON.parse(sent.input.split("\n").slice(1).join("\n")).request,
        request,
      );
      return Response.json({
        output: [
          {
            content: [
              { type: "output_text", text: JSON.stringify({ action }) },
            ],
          },
        ],
      });
    };
    const response = await POST(
      new Request("http://localhost/api/interpret", {
        method: "POST",
        body: JSON.stringify({
          request,
          project: { schemaVersion: 2, name: "Test", blocks: [], streams: [] },
        }),
      }),
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.action, action);
    const { previewAction } = await import("./actions");
    const { empty, calculate } = await import("./model");
    const preview = previewAction(empty, result.action).project;
    assert.deepEqual(preview.blocks[0].spec, action.spec);
    assert.ok(
      Math.abs(calculate(preview)[preview.blocks[0].id].total! - 100) < 1e-8,
    );
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
