import { connectAddition } from "./connections";
import { nextBlockPosition } from "./placement";
import { actionSchema, Block, Project, projectSchema } from "./model";
const common = ["basis"];
export function previewAction(project: Project, raw: unknown, port?: number) {
  const action = actionSchema.parse(raw);
  if (action.type === "add") {
    const block: Block = {
      id: crypto.randomUUID(),
      name: action.name,
      kind: action.kind,
      position: nextBlockPosition(project, action.connectFrom),
      spec: action.spec || { basis: "kg/h" },
    };
    const plan = connectAddition(
      project,
      block,
      action.connectFrom,
      port,
      action.autoConnect !== false || !!action.connectFrom,
    );
    const streams = plan.project.streams;
    if (action.connectTo) {
      if (!project.blocks.some((b) => b.id === action.connectTo))
        throw Error("Requested connection references an unknown block.");
      if (block.kind === "Product")
        throw Error("Product has no outgoing material port.");
      const open = streams.find((s) => s.source === block.id && !s.target);
      if (open) open.target = action.connectTo;
    }
    return {
      project: projectSchema.parse({ ...plan.project, streams }),
      choices: plan.choices,
      notes: [
        "One block will be added. No engineering specifications are invented.",
        plan.note,
      ].filter(Boolean),
    };
  }

  const b = project.blocks.find((b) => b.id === action.id);
  if (!b) throw Error("Selected block no longer exists.");
  let notes: string[] = [];
  if (action.type === "replace") {
    const ins = project.streams.filter((s) => s.target === b.id).length,
      outs = project.streams.filter((s) => s.source === b.id).length;
    if (action.kind === "Feed" && ins)
      throw Error(
        "Feed replacement is incompatible with incoming connections.",
      );
    if (
      action.kind === "Product" &&
      project.streams.some(
        (s) => s.source === b.id && (s.target || s.conditions),
      )
    )
      throw Error(
        "Product replacement is incompatible with outgoing connections.",
      );
    if (!["Feed", "Mixer"].includes(action.kind) && ins > 1)
      throw Error("Replacement supports one inlet; reconnect first.");
    if (
      !["Splitter", "Separation", "Product"].includes(action.kind) &&
      outs > 1
    )
      throw Error("Replacement supports one outlet; reconnect first.");
    const supported: Record<Block["kind"], string[]> = {
      Feed: [
        "components",
        "total",
        "composition",
        "flows",
        "temperature",
        "pressure",
        "phase",
      ],
      Reaction: [
        "stoichiometry",
        "reactant",
        "conversion",
        "extent",
        "catalyst",
        "temperature",
        "pressure",
        "phase",
      ],
      Mixer: ["temperature", "pressure", "phase"],
      Splitter: ["splits", "splitRatios", "outletTotals"],
      Separation: [
        "outletCount",
        "recoveries",
        "outletFlows",
        "outletPurities",
        "outletSplits",
        "outletTotals",
        "purityGoals",
        "separationMethod",
        "temperature",
        "pressure",
      ],
      "Heating/Cooling": [
        "thermalMode",
        "temperature",
        "pressure",
        "pressureDrop",
        "duty",
        "utility",
        "phase",
      ],
      Product: [],
    };
    const fields = Object.keys(b.spec).filter(
      (k) => !common.includes(k) && !supported[action.kind].includes(k),
    );
    notes = [
      `Connections and specification data are retained. ${fields.length ? `Fields unused by ${action.kind}: ${fields.join(", ")}. They remain available in advanced JSON.` : "All existing fields are compatible."}`,
      `Review required ${action.kind} specifications: ${supported[action.kind].join(", ") || "incoming material streams"}. No missing values are invented.`,
    ];
  }
  return {
    choices: undefined,
    project: projectSchema.parse({
      ...project,
      streams:
        action.type === "replace" && action.kind === "Product"
          ? project.streams.filter((s) => s.source !== b.id)
          : project.streams,
      blocks: project.blocks.map((item) =>
        item.id !== b.id
          ? item
          : action.type === "edit"
            ? { ...item, spec: action.spec }
            : { ...item, kind: action.kind },
      ),
    }),
    notes: notes.length
      ? notes
      : [
          "Specifications will be updated. Downstream balances will recalculate immediately.",
        ],
  };
}
