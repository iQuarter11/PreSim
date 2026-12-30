import { Project } from "./model";
export const example: Project = {
  schemaVersion: 2,
  name: "Glycerol feed · split & recombine",
  brief: {
    mission:
      "Practice material balances on a crude glycerol stream: split it, recombine it and warm it to 80 °C without losing any component.",
    inputs: ["crude glycerol (glycerol, water, methanol, FFAs)"],
    outputs: ["warmed glycerol product"],
    goals: [
      {
        metric: "recovery",
        target: "100% of every component reaches the product",
      },
      { metric: "other", target: "Product at 80 °C" },
    ],
  },
  blocks: [
    {
      id: "feed",
      name: "Crude glycerol",
      kind: "Feed",
      position: { x: 40, y: 200 },
      spec: {
        basis: "kg/h",
        total: 100,
        temperature: 25,
        pressure: 1.01325,
        phase: "liquid",
        composition: { glycerol: 0.8, water: 0.1, methanol: 0.05, FFAs: 0.05 },
      },
    },
    {
      id: "split",
      name: "30 / 70 split",
      kind: "Splitter",
      position: { x: 300, y: 200 },
      spec: { basis: "kg/h", splits: { branch30: 0.3 } },
    },
    {
      id: "mix",
      name: "Recombine",
      kind: "Mixer",
      position: { x: 570, y: 200 },
      spec: {
        basis: "kg/h",
        temperature: 25,
        pressure: 1.01325,
        phase: "liquid",
      },
    },
    {
      id: "heat",
      name: "Warm to 80 °C",
      kind: "Heating/Cooling",
      position: { x: 840, y: 200 },
      spec: { basis: "kg/h", temperature: 80, pressureDrop: 0 },
    },
    {
      id: "product",
      name: "Material product",
      kind: "Product",
      position: { x: 1100, y: 200 },
      spec: { basis: "kg/h" },
    },
  ],
  streams: [
    { id: "raw", name: "Raw feed", source: "feed", target: "split" },
    { id: "branch30", name: "30% branch", source: "split", target: "mix" },
    { id: "branch70", name: "70% branch", source: "split", target: "mix" },
    { id: "combined", name: "Combined", source: "mix", target: "heat" },
    { id: "warm", name: "Warm product", source: "heat", target: "product" },
  ],
};
