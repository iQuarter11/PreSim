import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, Project, calculate, projectSchema } from "./model";
import { outletAssignments, separationOutletCount } from "./outlets";
function process(count = 3): Project {
  return {
    ...empty,
    blocks: [
      {
        id: "f",
        name: "Feed",
        kind: "Feed",
        position: { x: 0, y: 0 },
        spec: { basis: "kg/h", flows: { A: 100 } },
      },
      {
        id: "s",
        name: "Separator",
        kind: "Separation",
        position: { x: 200, y: 0 },
        spec: {
          basis: "kg/h",
          outletCount: count,
          recoveries: { A: { s1: 0.2, s2: 0.3 } },
        },
      },
      ...[1, 2, 3].map((i) => ({
        id: `p${i}`,
        name: `Product ${i}`,
        kind: "Product" as const,
        position: { x: 400, y: 100 * i },
        spec: { basis: "kg/h" as const },
      })),
    ],
    streams: [
      { id: "in", name: "Feed", source: "f", target: "s" },
      ...[1, 2, 3].map((i) => ({
        id: `s${i}`,
        name: `Outlet ${i}`,
        source: "s",
        target: `p${i}`,
        sourcePort: i,
      })),
    ],
  };
}
test("three-outlet separator calculates and conserves component flow", () => {
  const p = projectSchema.parse(process());
  const result = calculate(p);
  assert.equal(result.s.status, "calculated");
  assert.ok(Math.abs(result.s3.total! - 50) < 1e-8);
  assert.equal(result.s1.total! + result.s2.total! + result.s3.total!, 100);
});
test("increasing outlet count creates open streams and requires independent distributions", () => {
  const p = process(4);
  const result = calculate(p);
  assert.equal(result.s.status, "incomplete");
  assert.doesNotMatch(result.s.message, /connect/i);
  assert.equal(
    projectSchema.parse(p).streams.filter((s) => !s.target).length,
    1,
  );
  assert.equal(p.streams.length, 4);
});
test("reducing connected outlet count is rejected without removing any data", () => {
  const p = process(2),
    before = JSON.stringify(p);
  const result = projectSchema.safeParse(p);
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.error.message, /Outlet 3/);
  assert.equal(JSON.stringify(p), before);
});
test("duplicate outlet use is rejected", () => {
  const p = process();
  p.streams[2].sourcePort = 1;
  assert.equal(projectSchema.safeParse(p).success, false);
});
test("legacy streams receive stable ports and survive JSON roundtrip", () => {
  const p = process();
  delete p.blocks[1].spec.outletCount;
  p.streams.forEach((s) => delete s.sourcePort);
  const normalized = projectSchema.parse(p);
  assert.deepEqual(outletAssignments(normalized, "s"), { s1: 1, s2: 2, s3: 3 });
  assert.equal(separationOutletCount(normalized, "s"), 3);
  assert.deepEqual(
    projectSchema.parse(JSON.parse(JSON.stringify(normalized))),
    normalized,
  );
  normalized.streams = normalized.streams.filter((s) => s.id !== "s1");
  assert.equal(outletAssignments(normalized, "s").s3, 3);
});
test("count must be a supported integer and unused outlets can be removed", () => {
  for (const count of [1, 2.5, 101])
    assert.equal(projectSchema.safeParse(process(count)).success, false);
  const p = process(4);
  assert.equal(projectSchema.safeParse(p).success, true);
  p.blocks[1].spec.outletCount = 3;
  assert.equal(projectSchema.safeParse(p).success, true);
});
