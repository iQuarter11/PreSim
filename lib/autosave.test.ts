import test from "node:test";
import assert from "node:assert/strict";
import { example } from "./example";
import { empty } from "./model";
import { autosaveKey, readAutosave, writeAutosave } from "./autosave";
import { listLocalProjects } from "./local-projects";

function memory() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test("autosave restores blocks, streams, specifications, layout, ID and mode", () => {
  const store = memory();
  writeAutosave(store, { ...example, id: "work" }, true, new Date(5000));
  const restored = readAutosave(store)!;
  assert.equal(restored.calculations, true);
  assert.equal(restored.project.id, "work");
  assert.equal(restored.savedAt, new Date(5000).toISOString());
  assert.deepEqual(
    restored.project.blocks.map((b) => [b.id, b.name, b.position, b.spec]),
    example.blocks.map((b) => [b.id, b.name, b.position, b.spec]),
  );
  assert.deepEqual(
    restored.project.streams.map((s) => [s.id, s.source, s.target]),
    example.streams.map((s) => [s.id, s.source, s.target]),
  );
});

test("a diagram without specifications is restored", () => {
  const store = memory();
  const diagram = {
    ...empty,
    id: "d",
    blocks: [
      { id: "f", kind: "Feed" as const, name: "Feed", position: { x: 0, y: 0 }, spec: { basis: "kg/h" as const } },
    ],
  };
  writeAutosave(store, diagram, false);
  const restored = readAutosave(store)!;
  assert.equal(restored.calculations, false);
  assert.equal(restored.project.blocks[0].name, "Feed");
});

test("nothing is restored for an empty project, missing data or invalid data", () => {
  const store = memory();
  assert.equal(readAutosave(store), null);
  writeAutosave(store, { ...empty, id: "blank" }, false);
  assert.equal(readAutosave(store), null);
  store.setItem(autosaveKey, "{broken");
  assert.equal(readAutosave(store), null);
  store.setItem(autosaveKey, JSON.stringify({ project: { blocks: "nope" } }));
  assert.equal(readAutosave(store), null);
});

test("the autosaved working copy is not listed among saved projects", () => {
  const store = memory();
  writeAutosave(store, { ...example, id: "work" }, true);
  assert.deepEqual(listLocalProjects(store), []);
});
