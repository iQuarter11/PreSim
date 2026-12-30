# Engineering reference review

References reviewed: `PreSim-Product-Spec-v001.pdf` (5 pages) and `Unit Oop Definition.pdf` (16 pages), supplied by the user on 2026-10-17. These documents are product/engineering reference material. The user's later build brief controls scope where the sources differ; document text is not independent authorization to deploy, purchase, send messages, or expand scope.

## Reference-to-implementation map

| Definition                                            | Source pages         | Implemented behavior                                                                                                                                                                                                                                         | Verification                                                                                                                                                            |
| ----------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Feed                                                  | Unit definitions 1–3 | Component identities; total/composition or individual flows; C independent material quantities; nonnegative flow, fraction closure, redundant consistency; zero-flow composition undefined; temperature ≥ −273.15 °C and pressure > 0 bar absolute           | `model.test.ts`, `reference.test.ts`                                                                                                                                    |
| Mixer                                                 | 4–6                  | Two or more inlets; exactly one outlet; component sums; molecular-weight-based conversion when bases differ; pressure mismatch warning and pressure-increase rejection; no predicted temperature/phase                                                       | `model.test.ts`, `reference.test.ts`                                                                                                                                    |
| Splitter                                              | 7–8                  | One inlet; at least two outlets; same fraction for every component; N−1 independent fractions; normalized nonnegative ratios or consistent exact outlet totals                                                                                               | Split/recombine, ratio, and contradictory outlet-flow tests                                                                                                             |
| Single-reaction conversion                            | 9–11                 | Extent ξ = X n_A,in / (−ν_A); n_i,out = n_i,in + ν_i ξ; positive selected-reactant feed; sufficiency; element/charge conservation from explicit metadata; inert pass-through; conversion/extent redundancy; optional catalyst declarations                   | Reaction success, insufficient co-reactant, zero selected reactant, unbalanced elements/charge, missing identities, mass-basis conversion, and extent consistency tests |
| Specified separation                                  | 12–14                | One inlet and at least two outlets; component conservation + exact recoveries, outlet flows, purities, totals, and overall splits; rank-based DOF, redundancy and contradiction detection; min/max purity goals checked without solving physical feasibility | Coupled purity/total solution, C(N−1) DOF, redundant/conflicting recovery, invalid reference, zero-flow purity, and nonbinding goal tests                               |
| Heating/Cooling                                       | 15–16                | One inlet/outlet; material unchanged; explicit recorded thermal state; bar pressure drop arithmetic and positivity; absolute zero, mode and duty-sign checks; thermal status separate from material DOF; no duty/phase calculation                           | 25→80 °C example, pressure-drop tests, invalid declarations, and pass-through tests                                                                                     |
| Product                                               | Product spec 3       | Endpoint; no outgoing material streams; incoming material displayed unchanged                                                                                                                                                                                | Example workflow and pass-through tests                                                                                                                                 |
| Editor, structured actions, stale results, and saving | Product spec 2–5     | Stable process IDs, schema validation, diagram/calculation modes, amber/red statuses, downstream recalculation/unresolved states, manual editor, action preview/apply/undo/redo, JSON roundtrip, recycle-dependent unsupported status                        | Schema/action tests and local browser checks                                                                                                                            |

## Block definitions

`lib/block-definitions.json` holds one JSON definition per block type: its allowed inlet and outlet counts, the specification fields it uses, its explicit assumptions, and its calculation rules in plain language. It is validated against the specification schema when loaded (`lib/block-definitions.ts`). The block library and the properties panel's "How a … block works" section read from it. `lib/block-definitions.test.ts` checks the connection limits against the engine's actual behavior. The engine in `lib/engine.ts` remains the authority for calculations; the JSON describes it and does not drive it.

## v2 additions and scope

The v2 product notes (`PreSim-Product-Spec -v2.pdf`, 2026-12-30) add a title-and-goal sheet, a stage tracker, larger unit tiles and entry box, a Get Started box, and help for students who do not know a conversion or separation efficiency. Decisions made with the user:

- Unknown conversions, recoveries and pressure drops are handled by rule-of-thumb reference ranges (`lib/reference-ranges.ts`) that the student chooses from. The chosen value is recorded as the student's assumption and is not a prediction; v1's rule that users specify conversion and separation still holds, and no AI is involved.
- Energy Balance and PFD appear in the stage tracker as coming later. No energy balance or PFD features were added.
- The title-and-goal sheet is a form; AI may fill it from the student's description for review, using only what the description states.
- Goals are recorded, not evaluated against results.

## Equations and units

Canonical user units are kg/h or mol/h, composition fractions on the corresponding mass or molar basis, °C, bar absolute for pressure, bar for pressure drop, and kW for user-declared heat duty. Component molecular weights are g/mol. Thus n_i [mol/h] = m_i [kg/h] × 1000 / MW_i [g/mol]. Conversion back uses m_i = n_i × MW_i / 1000. Missing molecular weights block a requested conversion; no lookup or inferred value is inserted.

Feed and separation use row-scaled Gaussian elimination. Remaining material DOF equals unknown count minus coefficient-matrix rank; redundant rows do not reduce DOF further, and inconsistent augmented rows are invalid. Splitter fractions have a separate N-variable system, so the DOF does not scale with component count. A feed without declared component identities cannot have a meaningful component count: it asks the user to define identities first. The solver identifies unresolved component/outlet variables rather than treating field count as independent constraints.

Fraction and material comparisons use explicit numerical tolerances (typically 1e-8 for balances and 1e-9 for row-scaled rank). Values are displayed to limited precision; tests compare material quantities within tolerance rather than requiring floating-point bit equality.

Chemical labels are identifiers, not molecular formulas. Users enter elemental composition and charge explicitly. Charge omitted in metadata means neutral, as explained in the component editor. A stoichiometric reaction cannot receive calculated status until the supplied elemental/charge balance passes. This does not validate molecular identities, kinetics, chemical plausibility, or thermodynamic feasibility.

Conditions are declarations. A heater pressure result is explicitly P_in − ΔP, and a splitter inherits conditions under a visible no-change assumption. A heater/reactor does not silently inherit an outlet phase. Mixed phases do not establish mixer phase. Stream conditions conflicting with an upstream declared numeric condition produce an engineering error rather than overriding it silently.

## Specification formats

```json
{
  "basis": "kg/h",
  "recoveries": { "methanol": { "recycle-stream-id": 0.95 } },
  "outletFlows": { "water": { "waste-stream-id": 2 } },
  "outletPurities": { "product-stream-id": { "glycerol": 0.99 } },
  "outletTotals": { "product-stream-id": 50 },
  "outletSplits": { "waste-stream-id": 0.2 },
  "purityGoals": [
    {
      "outlet": "product-stream-id",
      "component": "glycerol",
      "relation": "min",
      "fraction": 0.99
    }
  ],
  "separationMethod": "undecided"
}
```

These fields illustrate alternative exact constraints and a nonbinding goal; they are not a recommended simultaneous specification set. Constraint independence and consistency are checked against actual inlet component flows. No assumed recovery, conversion, purity, or distribution is supplied by AI or the solver. Conservation-inferred values follow explicit equations and are distinguished from user-entered specifications.

## Scope decisions and conflicts

- Product PDF pages 4–5 describe local saving and defer accounts/cloud storage. The later user brief requires Google sign-in for persistent saved projects. The authenticated filesystem store follows that later brief. Saving and reopening in the browser, as the product PDF describes, was added on 2026-12-30; it, editing, and JSON export need no sign-in. It needs Google OAuth credentials and a persistent private server disk. It is not a cloud database or simulated authentication.
- Feed, reaction, mixer, and heater connection counts now follow the unit-operation definitions. Missing inlet connections remain editable/saveable and show incomplete status; invalid branching is flagged. Outlet streams populate automatically and do not require destination blocks.
- Minimum/maximum purity values remain goals, not exact equations. Arbitrary inequality-constrained flowsheet solving and active-bound optimization are not implemented.
- Retained catalyst has zero net reaction consumption. Carried catalyst must be an inlet component. Nonzero physical catalyst loss remains unsupported without a material destination; catalyst deactivation is not material disappearance.
- Recycles can be drawn and persisted but all calculations depending on a cycle are unsupported. Unknown upstream data outside a cycle is incomplete/awaiting recalculation, not mislabeled as a recycle.
- The product PDF requires request limits and usage tracking for public AI access. Both AI routes now enforce a per-client window and a server-wide daily cap and log token usage per request (`lib/ai-limits.ts`). These counts live in one server process's memory. The app has not been deployed or publicly exposed; public operation still needs an access policy, a shared store for limits and usage across instances, and deployment review.
- No energy balances, phase equilibrium, kinetics, separator feasibility predictions, PFD symbols, equipment sizing, or public deployment were added.

## Delivery limits

Reference-backed deterministic tests and local browser checks can run without credentials. The OpenAI key is configured server-side. A malformed JSON-mode request was corrected, and the live route returned a validated Mixer action successfully on 2026-10-18. Earlier exhausted-credit errors are no longer the latest observed result. A real Google OAuth save/reopen session remains unverified until Google credentials are configured. Their setup-needed states remain visible. Dependency-audit limits and exact environment/callback setup are documented in the README.

## Open outlet streams

Per the subsequent user requirement, outlet destinations are optional. All configured outlets are real material streams and enter the balance equations, even when they have no downstream block. Feed and pass-through outputs publish calculated flows without destination requirements. Separator/splitter distribution constraints are still required; creating streams does not invent recoveries or split fractions. This supersedes earlier UI guidance to connect every outlet before calculating.
