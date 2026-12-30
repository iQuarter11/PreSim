import test from "node:test";
import assert from "node:assert/strict";
import { example } from "./example";
import {
  listLocalProjects,
  loadLocalProject,
  removeLocalProject,
  saveLocalProject,
} from "./local-projects";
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
test("saving and reopening preserves blocks, streams, specifications, layout and mode", () => {
  const store = memory();
  saveLocalProject(store, { ...example, id: "a", calculations: true });
  const opened = loadLocalProject(store, "a");
  assert.equal(opened.calculations, true);
  assert.deepEqual(
    opened.blocks.map((b) => [b.id, b.position, b.spec]),
    example.blocks.map((b) => [b.id, b.position, b.spec]),
  );
  assert.deepEqual(
    opened.streams.map((s) => [s.id, s.name, s.source, s.target]),
    example.streams.map((s) => [s.id, s.name, s.source, s.target]),
  );
});
test("saving again updates one copy and lists newest first", () => {
  const store = memory();
  saveLocalProject(store, { ...example, id: "a" }, new Date(1000));
  saveLocalProject(store, { ...example, id: "b", name: "B" }, new Date(2000));
  saveLocalProject(store, { ...example, id: "a", name: "A2" }, new Date(3000));
  assert.deepEqual(
    listLocalProjects(store).map((s) => s.name),
    ["A2", "B"],
  );
  removeLocalProject(store, "a");
  assert.throws(() => loadLocalProject(store, "a"), /no longer saved/);
  assert.equal(listLocalProjects(store).length, 1);
});
test("unreadable and unrelated entries are skipped but kept", () => {
  const store = memory();
  store.setItem("presim-project:bad", "{");
  store.setItem("other", "{}");
  assert.deepEqual(listLocalProjects(store), []);
  assert.equal(store.length, 2);
});
