import { actionSchema, specSchema } from "./model";

/** Preserve explicit engineering fields when AI flattens the action envelope. */
export function parseAIAction(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("AI did not return a process action. Please retry.");
  const action = { ...raw } as Record<string, unknown>;
  if (action.type === "add" || action.type === "edit") {
    let spec: Record<string, unknown> = {};
    if (action.spec !== undefined) {
      if (
        !action.spec ||
        typeof action.spec !== "object" ||
        Array.isArray(action.spec)
      )
        throw Error("AI returned unreadable specifications. Please retry.");
      spec = { ...action.spec };
    }
    for (const field of Object.keys(specSchema.shape)) {
      if (!(field in action)) continue;
      if (
        field in spec &&
        JSON.stringify(spec[field]) !== JSON.stringify(action[field])
      )
        throw Error(
          `AI returned conflicting ${field} specifications. Please retry.`,
        );
      spec[field] = action[field];
      delete action[field];
    }
    if (Object.keys(spec).length) action.spec = spec;
  }
  const allowed = new Set(
    action.type === "add"
      ? [
          "type",
          "kind",
          "name",
          "spec",
          "autoConnect",
          "connectFrom",
          "connectTo",
        ]
      : action.type === "edit"
        ? ["type", "id", "spec"]
        : ["type", "id", "kind"],
  );
  if (Object.keys(action).some((key) => !allowed.has(key)))
    throw Error(
      "AI returned unrecognized action fields. Please retry; no specifications were discarded.",
    );
  return actionSchema.parse(action);
}
