import test from "node:test";
import assert from "node:assert/strict";
import { example } from "./example";
import { clearDraft, restoreDraft, updateDrafts } from "./panel-drafts";

const splitter = example.blocks.find((b) => b.kind === "Splitter")!;
const mixer = example.blocks.find((b) => b.kind === "Mixer")!;
const editedSpec = JSON.stringify({ ...splitter.spec, splits: {} });

test("an unapplied edit is kept when another block is selected and restored on return", () => {
  let drafts = updateDrafts({}, splitter, "Renamed", editedSpec);
  // Editing the mixer does not affect the splitter's kept draft.
  drafts = updateDrafts(drafts, mixer, "Blend", JSON.stringify(mixer.spec));
  const shown = restoreDraft(drafts, splitter);
  assert.deepEqual(shown, {
    name: "Renamed",
    spec: editedSpec,
    kept: true,
    stale: false,
  });
  assert.equal(restoreDraft(drafts, mixer).kept, mixer.name !== "Blend");
});

test("editing back to the saved values, or discarding, clears the draft", () => {
  let drafts = updateDrafts({}, splitter, "Renamed", editedSpec);
  drafts = updateDrafts(drafts, splitter, splitter.name, JSON.stringify(splitter.spec));
  assert.deepEqual(drafts, {});
  drafts = updateDrafts({}, splitter, "Renamed", editedSpec);
  assert.deepEqual(clearDraft(drafts, splitter.id), {});
  assert.equal(restoreDraft({}, splitter).kept, false);
});

test("a draft is not restored over a block that changed elsewhere", () => {
  const drafts = updateDrafts({}, splitter, "Renamed", editedSpec);
  const changedElsewhere = { ...splitter, spec: { ...splitter.spec, basis: "mol/h" as const } };
  const shown = restoreDraft(drafts, changedElsewhere);
  assert.equal(shown.kept, false);
  assert.equal(shown.stale, true);
  assert.equal(shown.name, splitter.name);
  assert.equal(shown.spec, JSON.stringify(changedElsewhere.spec));
});

test("invalid JSON in a draft is kept rather than treated as unchanged", () => {
  const drafts = updateDrafts({}, splitter, splitter.name, "{not json");
  assert.equal(restoreDraft(drafts, splitter).spec, "{not json");
});
