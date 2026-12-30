import type { Project } from "./model";
import { briefStarted } from "./brief";
/** The four Get Started steps from the v2 spec, each checked off from the project. */
export function getStartedSteps(project: Project, calculating: boolean) {
  const described =
    project.blocks.some(
      (b) =>
        (b.kind === "Feed" &&
          (b.spec.total !== undefined ||
            !!b.spec.flows ||
            !!b.spec.composition ||
            !!b.spec.components?.length)) ||
        b.spec.temperature !== undefined ||
        b.spec.pressure !== undefined,
    ) || project.streams.some((s) => !!s.conditions);
  return [
    {
      title: "Fill out your title and goal sheet",
      detail:
        "Name the process, say what it is for, what comes in and out, and your targets.",
      done: briefStarted(project.name, project.brief),
    },
    {
      title: "Add units in order to drive change",
      detail:
        "Start with a Feed, then add units in process order. Each new unit connects to the last one.",
      done: project.blocks.length >= 2,
    },
    {
      title: "Define what you know about streams",
      detail:
        "Click a Feed to enter its components and flows. Leave unknowns blank.",
      done: described,
    },
    {
      title: "Switch to Calculation mode",
      detail:
        "See material balances and what is still missing. Energy balance and PFD modes come later.",
      done: calculating,
    },
  ];
}
