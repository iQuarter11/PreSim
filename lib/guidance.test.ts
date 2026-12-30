import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, Project } from "./model";
import { specificationReport, guidanceSchema } from "./specification-report";
import { POST } from "../app/api/guidance/route";
const project: Project = {
  ...empty,
  blocks: [
    {
      id: "f",
      name: "Feed",
      kind: "Feed",
      position: { x: 0, y: 0 },
      spec: { basis: "kg/h", total: 100, composition: { water: 1 } },
    },
  ],
};
test("guide accepts known material without a downstream destination", () => {
  const r = specificationReport(project, "f");
  assert.equal(r.dof, 0);
  assert.equal(r.materialDetermined, true);
  assert.equal(r.status, "calculated");
  assert.equal(r.outlets[0].to, "Open outlet (no destination required)");
  assert.ok(
    r.specified.some((s) => s.label === "Total flow" && s.value === "100"),
  );
});
test("AI guidance cannot supply authoritative statuses or numeric results", () => {
  assert.equal(
    guidanceSchema.safeParse({
      explanation: "Example",
      questions: [],
      nextSteps: [],
      status: "calculated",
      flows: { water: 100 },
    }).success,
    false,
  );
});
test("guidance route returns application report independently of model prose", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "test-secret";
    globalThis.fetch = async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      assert.match(request.input, /JSON/);
      assert.match(request.instructions, /authoritative/);
      return Response.json({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  explanation:
                    "Material is specified; an outlet connection is missing.",
                  questions: ["Where does this feed go?"],
                  nextSteps: ["Connect a downstream block."],
                }),
              },
            ],
          },
        ],
      });
    };
    const response = await POST(
      new Request("http://localhost/api/guidance", {
        method: "POST",
        body: JSON.stringify({ project, blockId: "f" }),
      }),
    );
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.report.status, "calculated");
    assert.equal(data.report.dof, 0);
    assert.match(data.guidance.explanation, /complete/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
test("guidance without credentials preserves the authoritative report", async () => {
  const oldKey = process.env.OPENAI_API_KEY;
  try {
    delete process.env.OPENAI_API_KEY;
    const r = await POST(
      new Request("http://localhost/api/guidance", {
        method: "POST",
        body: JSON.stringify({ project, blockId: "f" }),
      }),
    );
    assert.equal(r.status, 503);
    const body = await r.json();
    assert.equal(body.report.dof, 0);
    assert.equal(body.report.status, "calculated");
  } finally {
    if (oldKey !== undefined) process.env.OPENAI_API_KEY = oldKey;
  }
});
test("resolved material with open outlets needs no further specifications", () => {
  const report = specificationReport(project, "f");
  assert.equal(report.questionsToResolve.length, 0);
  assert.match(report.requiredNextSteps[0], /destination is optional/);
});
test("unsupported AI condition claims and redundant flow questions are not displayed", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "test-secret";
    globalThis.fetch = async () =>
      Response.json({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  explanation:
                    "The inlet temperature is 85 C and you must specify outlet flows.",
                  questions: ["What flow should the outlet have?"],
                  nextSteps: ["Enter more flow values."],
                }),
              },
            ],
          },
        ],
      });
    const response = await POST(
      new Request("http://localhost/api/guidance", {
        method: "POST",
        body: JSON.stringify({ project, blockId: "f" }),
      }),
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.ok(!body.guidance.explanation.includes("85"));
    assert.match(body.guidance.explanation, /complete/);
    assert.deepEqual(body.guidance.questions, []);
    assert.match(body.guidance.nextSteps[0], /destination is optional/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
