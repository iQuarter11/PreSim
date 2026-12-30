import type { Block } from "./model";
/** Unapplied properties-panel edits, kept per block while other blocks are selected. */
export type PanelDraft = {
  name: string;
  spec: string;
  /** The saved values the draft was started from. */
  savedName: string;
  savedSpec: string;
};
export type PanelDrafts = Record<string, PanelDraft>;
/**
 * Values to show when a block's panel opens. A kept draft is restored only if
 * the block has not been changed elsewhere since (undo, guided window, AI
 * edit); otherwise the saved block is shown and `stale` reports the dropped draft.
 */
export function restoreDraft(drafts: PanelDrafts, block: Block) {
  const savedSpec = JSON.stringify(block.spec);
  const draft = drafts[block.id];
  if (draft && draft.savedName === block.name && draft.savedSpec === savedSpec)
    return { name: draft.name, spec: draft.spec, kept: true, stale: false };
  return { name: block.name, spec: savedSpec, kept: false, stale: !!draft };
}
/** Records or clears a block's draft; an edit back to the saved values clears it. */
export function updateDrafts(
  drafts: PanelDrafts,
  block: Block,
  name: string,
  spec: string,
): PanelDrafts {
  const savedSpec = JSON.stringify(block.spec);
  let same = name === block.name;
  try {
    same &&= JSON.stringify(JSON.parse(spec)) === savedSpec;
  } catch {
    same = false;
  }
  const rest = { ...drafts };
  delete rest[block.id];
  return same
    ? rest
    : {
        ...rest,
        [block.id]: { name, spec, savedName: block.name, savedSpec },
      };
}
export function clearDraft(drafts: PanelDrafts, id: string): PanelDrafts {
  if (!(id in drafts)) return drafts;
  const rest = { ...drafts };
  delete rest[id];
  return rest;
}
