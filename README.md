# PreSim

A local Next.js / TypeScript / React Flow application for preliminary steady-state material balances. Engineering state is defined by the Zod schema in `lib/model.ts`; canvas IDs map directly to model IDs. Calculations do not call AI. No deployment or remote push has been performed.

## Run

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Choose **Design only** or **With material balances** to begin, or **explore an example** to load a 100 kg/h glycerol feed, 30/70 split, recombination, heater, and product. Switch between them at any time with the large **Design / Calculate** switch at the bottom left or the stage tracker at the top right. In narrow windows use the Library / Canvas / Inspector tabs.

Add units by clicking a tile in the unit bank or dragging it onto the canvas. The tiles use the v2 names Feed, Reactor, Mixer, Splitter, Separator, Heat Exchange and Product; projects still store the original block types (Reaction, Separation, Heating/Cooling), so earlier exports load unchanged. Drag right-hand source handles to left-hand target handles. Select blocks/streams to rename them, edit specifications, inspect results, or delete them. Form values are drafts until **Apply specifications**. Component flows and compositions use named editable rows. Unit properties open in the properties panel. Undo restores the previous process snapshot, including applied interpreted actions and replacements; Redo restores undone snapshots.

**Save** keeps the project in this browser; **Projects** lists, reopens, and deletes saved copies. The working project is also written to this browser after every change and restored when the page is refreshed or reopened; this working copy is not listed under **Projects**, and choosing **New** replaces it. Browser storage is lost if site data is cleared, and two tabs share one working copy, so use Save or Export JSON for copies you want to keep. The diagram/calculation choice is saved with the project. Import validates schema version, IDs, connections, positions, and specifications. Account saving, also under **Projects**, is authenticated and stores one current project per Google account.

### Workspace layout (v2)

- **What are we working on?** At the top left, the title-and-goal sheet records the project title, its mission, what comes in and goes out at the battery limits, and goals such as purity or yield. It is saved with the project (`brief` in the JSON). Goals are recorded targets; PreSim does not check whether the process meets them. A student can also describe the project in their own words and choose **Fill in the fields with AI**, which only fills the form for them to check before saving (`/api/brief`).
- **Stage tracker:** Design → Material Balance → Energy Balance → PFD. Design and Material Balance switch modes; Energy Balance and PFD are shown as coming later.
- **Unit bank:** the natural-language box at the top ("Enter here to add a unit…") previews one change for review, then search, the unit tiles, component definitions, and the Design / Calculate switch at the bottom.
- **Get Started:** a box on the canvas lists the four steps (title and goal sheet, add units in order, define what you know about streams, switch to Calculation mode) and checks them off from the project. It shrinks to one line once there is a diagram and can be hidden.
- **Don't know a value?** In the properties panel of a Reactor, Separator or Heat Exchange, this shows rule-of-thumb ranges for conversion, recovery or pressure drop in common situations. Choosing one puts the typical value into the form as an unapplied edit and records it as the student's assumption (`assumedValues` in the block's spec), listed until they remove the label. These are general preliminary-design heuristics, not data for any system; no AI is involved and the calculation treats the value like a typed one.

## Credentials and persistent storage

Copy `.env.example` to `.env.local` and populate it yourself. Never use a `NEXT_PUBLIC_` prefix for secrets. The configured key is kept only in the Git-ignored `.env.local`, with owner-only file permissions. It is read server-side.

- `OPENAI_API_KEY`: replacement OpenAI project API key with billing enabled. Optional; manual editing and deterministic calculations work without it.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: create a Google Cloud project, configure its OAuth consent screen and testing users, then create a Web Application OAuth client.
- `NEXTAUTH_URL`: `http://localhost:3000` during development. Use the same hostname in the browser.
- `NEXTAUTH_SECRET`: generate a random session secret, for example with `openssl rand -base64 32`.
- `PRESIM_DATA_DIR`: optional absolute path to a private writable persistent directory. Default is `.presim-data` under the repository, ignored by Git. This is a real server-side filesystem store, suitable for a single Node server with a persistent disk. It is not a managed cloud database and must not be placed on ephemeral serverless storage. Back up this directory yourself.

- `PRESIM_AI_REQUESTS_PER_CLIENT`, `PRESIM_AI_CLIENT_WINDOW_MINUTES`, `PRESIM_AI_REQUESTS_PER_DAY`: optional AI request limits. Defaults are 20 requests per client every 10 minutes and 300 requests per day for the whole server, shared by `/api/interpret`, `/api/guidance` and `/api/brief`. Requests over a limit get HTTP 429 with a plain message; manual editing and calculations keep working. Each AI request logs an `[ai-usage]` line with the route, a short hash of the client address (never the address itself), and the token counts OpenAI reports. Counts are kept in server memory and reset when the server restarts, which suits a single Node server; several server instances would need a shared store.

Google OAuth authorized JavaScript origin: `http://localhost:3000`.
Google OAuth authorized redirect URI: `http://localhost:3000/api/auth/callback/google`.
If using 127.0.0.1, configure matching values and register that callback separately. Restart Next.js after changing environment variables. For eventual hosting, replace these URLs with the HTTPS app origin and register the corresponding callback; public deployment is outside this task.

Google OAuth uses NextAuth JWT sessions and requires a verified Google email. All project reads/writes check the server session, files are keyed by a hash of the signed-in email, and writes check the request origin. Save/Open show setup-needed states when credentials are absent; no fake account or fake save is used.

## Material rules and boundaries

The engine in `lib/engine.ts` follows the supplied unit-operation definitions. Detailed equations, reference pages, supported cases, and boundaries are documented in [ENGINEERING.md](ENGINEERING.md).

- All flows use `kg/h` or `mol/h`. Molecular weights in project component definitions are **g/mol** and are required for mass–mole conversion, including lumped FFAs. No weights or chemical identities are inferred.
- All temperatures are **°C**, absolute pressures are **bar absolute**, pressure drops are **bar**, and recorded duties are **kW**. Fractions are **0–1**, with an explicit mass or molar flow/composition basis. Structural validation allows incomplete or engineering-invalid specifications to be saved; the deterministic engine assigns their engineering status.
- Current exports are **schema version 2**. Version 1 imports migrate stream pressure and block pressure-drop values from the earlier kPa convention to bar. Layout, IDs, labels, and specifications are retained.
- Feed material DOF is the rank deficit for its declared components. A feed closes with C component flows or total plus C−1 independent composition fractions. Declare `components` when some component values are not yet known.
- Mixer requires at least two inlets and one outlet. Bases are converted only with molecular weights; pressure mismatches are flagged and pressure increase is rejected.
- Splitter accepts `splits`, `splitRatios`, or `outletTotals`, keyed by outgoing stream IDs. N−1 independent split fractions determine N outlets. Redundant exact values must be consistent.
- Separation supports `recoveries` and `outletFlows` keyed by component then outlet ID; `outletPurities` keyed by outlet ID then component; and `outletSplits`/`outletTotals` keyed by outlet ID. Basis is explicitly chosen in the form. A linear equation solver counts independent constraints against C(N−1) initial DOF, reports redundancy/conflicts, and rejects negative outlet flow or purity on a zero-flow outlet. `purityGoals` with min/max relations are checked after a solution and do not close DOF. A declared `separationMethod` does not establish physical feasibility.
- Reaction accepts signed `stoichiometry`, positive-inlet `reactant`, and `conversion` in [0,1] or `extent` in mol/h. If both are supplied they must agree. Element counts and optional charge must be supplied in project component definitions; a missing elemental identity is incomplete, never silently validated. Nonreacting species pass through. Optional catalyst declarations cannot imply net catalyst consumption; nonzero physical losses remain unsupported without a material destination.
- Heating/Cooling preserves material, records a target temperature and/or duty, and checks absolute zero, nonnegative pressure drop, positive outlet pressure, declared mode direction, and duty sign. P_out = P_in − pressureDrop is supported as explicit pressure arithmetic. Missing pressure drop is shown as an explicit zero-drop assumption. Thermal status is tracked separately from material DOF. Outlet phase is not inferred. Product is a read-only material endpoint.
- A zero-flow stream has undefined composition. Conditions remain recorded declarations, except explicitly identified pressure-drop arithmetic and no-change inheritance through a splitter. There is no predicted outlet phase, temperature, or duty for mixing/reaction/separation.
- Recycle-dependent calculations remain unsupported. Other unresolved upstream blocks display an awaiting-recalculation message. Results are recomputed on edits; stale numerical results are not retained.

These are preliminary material calculations, not verified physical predictions. Energy balances, VLE, kinetics, physical separation feasibility, equipment sizing, and a flowsheet-wide constraint/recycle solver remain excluded.

## Natural-language actions

`/api/interpret` calls the server-side OpenAI Responses API using JSON mode. The current specification schema is supplied to the interpreter; the server validates the proposed action and resulting project before returning it. Zod validates the returned single add/edit/replace action; the same project validation runs before applying it. Ambiguous requests return one clarification. Actions are previewed, never automatically applied, and are undoable. The model receives the current project to interpret explicit edits, not permission to design a process. Library search is entirely local. Replacement compatibility checks reject incompatible connection counts and endpoint directions; existing specifications remain available and the preview calls out fields requiring review.

The server integration follows the [official OpenAI structured output documentation](https://developers.openai.com/api/docs/guides/structured-outputs). The live AI route was verified successfully on 2026-10-18 with a schema-validated Mixer addition. JSON-mode input explicitly requests JSON, as required by the provider. Earlier connection checks reported exhausted project credits; the latest end-to-end endpoint check succeeds.

## Validation

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Focused tests cover acceptance examples, schema rejection and v1 migration, independent equation rank, exact separation purity/flow constraints, reaction element/charge checks and conversions, pressure/thermal declaration checks, downstream invalidation, action previews, and replacement compatibility. Browser checks cover example loading, feed results, editing, undo, and credential setup states. Google OAuth remains unverified without credentials. Live interpretation with the configured OpenAI key returned a validated action successfully on 2026-10-18.

## Reference review

Both supplied PDFs were read after their filesystem paths became available: the five-page product specification and sixteen-page unit-operation definitions. The implementation and focused tests were updated against their equations, units, DOF rules, and validation checks. See [ENGINEERING.md](ENGINEERING.md) for the comparison and verification record.

The product PDF defers accounts/cloud storage and describes unsigned local saves; the later user brief requires real Google sign-in for persistent saving. The later brief takes precedence: unsigned editing, saving in the browser, and JSON export are available, with optional authenticated server-side persistence. No cloud database is configured. The optional energy arrow and later PFD/physical-model features are not part of this material-only release.

During Google sign-in, the working project is held temporarily in the current tab's session storage and restored on return. This prevents OAuth navigation from discarding unsigned edits; it is not an account save. Open Projects and select Save to account after returning.

Dependency audit (2026-12-30): Next.js 16.4.2 had moderate-severity npm advisories (cache disclosure and poisoning, image-optimization SVG bypass, Edge-runtime cookie exposure, and response injection in self-hosted apps). The project now uses Next.js 16.5.3 and `eslint-config-next` 16.5.3, and `npm audit --omit=dev` reports no production advisories. The full audit still reports nine development-only findings (one critical in `cross-spawn`, eight moderate in `minimatch`, `semver` and the `typescript-eslint` packages), all reached through ESLint. npm reports non-breaking fixes for them; they have not been applied yet. These tools are used for local linting, not for the running app or its material calculations.

### Variable separator outlets

Select a Separation block and set **Number of outlets (2–100)** in its specifications window, then choose **Apply specifications**. Each numbered handle accepts one outgoing material stream. Every configured outlet automatically receives a stream; recovery fields follow these streams, and downstream destinations are optional. Increasing the count preserves all existing connections and specifications. Reductions that would remove connected outlets are blocked and identify the streams to disconnect first. Outlet counts and stable stream-to-port assignments are included in JSON exports and undo/redo. Legacy separators infer their count from existing connections and receive port assignments on import. Dynamic handle updates follow the [React Flow handle guidance](https://reactflow.dev/learn/customization/handles).

### Block placement

Dragging from the library places the new block's top-left corner at the drop point, accounting for the current canvas pan and zoom. The viewport does not automatically recenter after a drop. Click-added and AI-generated blocks default to 80 canvas units beyond the right edge of the existing diagram; wide Separation blocks are included in that calculation. Use Fit View when you want to show the full diagram.

### Automatic streams when adding units

New units connect from the most recently added block's available output to their input, whether added by click, drop, or an AI action. Unit and stream are saved as one undoable edit. If the previous Separator has multiple free outlets, choose an outlet before adding; its numbered port is retained in the process model. Feeds remain independent. A Product endpoint or an occupied single-output block is not given an invalid outgoing branch. AI requests can explicitly opt out with `autoConnect:false`; previews show the proposed stream. No material specifications are invented.

### Guided unit specifications and visual action review

Click a block to show its properties panel: validation status, calculated results, the explicit assumptions behind them, your recorded specifications, and the editable form. Assumptions (such as zero pressure drop or unchanged splitter conditions) are listed separately from amber warnings. Statuses are calculated, incomplete (amber), invalid or conflicting (red), unsupported, and awaiting recalculation for blocks waiting on an unresolved upstream block. Click its status badge, or **Open guided window** in the panel, to open its unit-operation window. The window shows the block, editable named fields, an authoritative validation report, currently recorded specifications, and a server-side AI specification coach. Feed composition/flow inputs use component rows; separator inputs use named streams. Stream selection opens its inspector in the same panel.

The coach automatically explains the saved unit when opened, asks focused questions, and suggests which inputs to supply. Draft validation updates immediately. Refresh AI guidance to explain draft values before saving; a visible note identifies advice that refers to earlier values. Missing inlet connections are distinguished from missing material DOF; outlet destinations are optional. The coach cannot assign statuses, change numeric results, choose conversions/recoveries, or apply assumptions. Guidance requires the server API key; manual editing and validation continue if guidance is unavailable. Repeated openings reuse matching advice during the browser session.

A natural-language change entered in the coach produces a separate reviewable specification edit. Initial add/edit/replace previews now show a visual block and readable fields rather than raw JSON. Apply specifications/Apply change commit validated, undoable updates; canceling a preview leaves the project unchanged. JSON remains the project import/export format, not the normal unit-editing interface.

The coach's required-input questions and next-step checklist are grounded in the deterministic validation report. An explanation that introduces unsupported condition claims or repeats numeric values falls back to a validated plain-language explanation. Inlet conditions and heater outlet targets are distinguished explicitly; already-determined material flows are not requested again.

### Open outlet streams

Every non-Product block automatically receives its material outlet stream(s), including every configured separator outlet and at least two splitter outlets. Streams may have no `target`; they carry calculated material and recorded conditions without requiring downstream equipment. Canvas endpoint circles are presentation only, not Product blocks. Connecting downstream equipment reuses the same stream ID, name and conditions; removing that equipment leaves the upstream stream open. Existing version 2 projects populate missing outlets when loaded. Missing inlet material or independent engineering constraints still produce incomplete balances.
