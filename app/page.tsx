"use client";
import {
  openStreamNodes,
  openEndpointId,
  attachStream,
  removeBlock,
} from "../lib/open-streams";
import BlockGuide from "./BlockGuide";
import BlockPanel from "./BlockPanel";
import ProjectsDialog from "./ProjectsDialog";
import { loadLocalProject, saveLocalProject } from "../lib/local-projects";
import ActionReview from "./ActionReview";
import { connectAddition, ConnectionChoice } from "../lib/connections";
import { nodeTypes, edgeTypes } from "./FlowElements";
import { example } from "../lib/example";
import ComponentEditor from "./ComponentEditor";
import { outletAssignments, separationOutletCount } from "../lib/outlets";
import { previewAction } from "../lib/actions";
import BalanceResult from "./BalanceResult";
import { nextBlockPosition } from "../lib/placement";
import { movedProject, Positions, withPositions } from "../lib/drag";
import { clearDraft, PanelDrafts, updateDrafts } from "../lib/panel-drafts";
import { readAutosave, writeAutosave } from "../lib/autosave";
import { displayStatus, statusClass } from "../lib/result-view";
import { blockDefinitions, matchesSearch } from "../lib/block-definitions";
import ProjectBrief from "./ProjectBrief";
import StageTracker from "./StageTracker";
import ModeSwitch from "./ModeSwitch";
import GetStarted from "./GetStarted";
import { useMemo, useState, useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  ReactFlowInstance,
} from "@xyflow/react";
import {
  empty,
  kinds,
  Project,
  Block,
  calculate,
  projectSchema,
} from "../lib/model";
function droppedNode(event: MouseEvent | TouchEvent) {
  const point = "changedTouches" in event ? event.changedTouches[0] : event;
  return point
    ? document
        .elementFromPoint(point.clientX, point.clientY)
        ?.closest(".react-flow__node")
        ?.getAttribute("data-id")
    : undefined;
}
const blank = (): Project => ({ ...empty, id: crypto.randomUUID() });
export default function Page() {
  const [started, setStarted] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const reconnecting = useRef(false);
  const requestInput = useRef<HTMLTextAreaElement>(null);
  const [interpreting, setInterpreting] = useState(false);
  const flow = useRef<Pick<ReactFlowInstance, "screenToFlowPosition"> | null>(
    null,
  );
  const [guideId, setGuideId] = useState<string | null>(null);
  const [pendingManual, setPendingManual] = useState<Block | null>(null);
  const [chosenPort, setChosenPort] = useState<number | undefined>(undefined);
  const [panel, setPanel] = useState("canvas"),
    [p, setP] = useState<Project>(blank),
    [history, setHistory] = useState<Project[]>([]),
    [future, setFuture] = useState<Project[]>([]),
    [selected, select] = useState(""),
    [search, filter] = useState(""),
    [mode, setMode] = useState(false),
    [notice, setNotice] = useState(""),
    [request, setRequest] = useState(""),
    [proposal, setProposal] = useState<unknown>(null);
  const [configuration, setConfiguration] = useState({
    ai: null as boolean | null,
    save: false,
  });
  // Restore the working copy after a refresh, then keep it written after every change.
  const [autosaveReady, setAutosaveReady] = useState(false);
  useEffect(() => {
    try {
      const saved = readAutosave(localStorage);
      if (saved) {
        /* eslint-disable react-hooks/set-state-in-effect -- browser storage is only readable after hydration */
        setP(saved.project);
        setMode(saved.calculations);
        setStarted(true);
        setNotice(
          "Your unsaved work was restored from this browser. Use Save or Export JSON to keep a named copy.",
        );
      }
    } catch {}
    setAutosaveReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (!autosaveReady) return;
    try {
      writeAutosave(localStorage, p, mode);
    } catch {}
  }, [p, mode, autosaveReady]);
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((config) => {
        setConfiguration(config);
        const draft = sessionStorage.getItem("presim-oauth-draft");
        if (draft) {
          try {
            const restored = projectSchema.parse(JSON.parse(draft));
            setP({ ...restored, id: restored.id ?? crypto.randomUUID() });
            setMode(restored.calculations ?? false);
            setStarted(true);
            setNotice(
              "Working project restored after sign-in. Open Projects and choose Save to account to persist it.",
            );
            sessionStorage.removeItem("presim-oauth-draft");
          } catch {
            sessionStorage.removeItem("presim-oauth-draft");
          }
        }
      })
      .catch(() => {});
  }, []);
  const results = useMemo(() => calculate(p), [p]);
  // Live positions while dragging; committed as one undoable edit on release.
  const [dragging, setDragging] = useState<Positions>({});
  const shown = useMemo(() => withPositions(p, dragging), [p, dragging]);
  const [drafts, setDrafts] = useState<PanelDrafts>({});
  const [editingBrief, setEditingBrief] = useState(false);
  const [showGetStarted, setShowGetStarted] = useState(true);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- browser storage is only readable after hydration */
    try {
      if (localStorage.getItem("presim-get-started-hidden"))
        setShowGetStarted(false);
    } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  function toggleGetStarted(show: boolean) {
    setShowGetStarted(show);
    try {
      if (show) localStorage.removeItem("presim-get-started-hidden");
      else localStorage.setItem("presim-get-started-hidden", "1");
    } catch {}
  }
  const block = p.blocks.find((b) => b.id === selected),
    stream = p.streams.find((s) => s.id === selected);
  function commit(next: Project) {
    const v = projectSchema.safeParse(next);
    if (!v.success) {
      setNotice(v.error.issues.map((i) => i.message).join(" "));
      return false;
    }
    setHistory((h) => [...h, p]);
    setFuture([]);
    setP(v.data);
    return true;
  }
  function openProject(next: Project) {
    if (!commit({ ...next, id: next.id ?? crypto.randomUUID() })) return false;
    if (next.calculations !== undefined) setMode(next.calculations);
    setStarted(true);
    select("");
    setGuideId(null);
    return true;
  }
  function start(calculations: boolean) {
    setMode(calculations);
    setStarted(true);
  }
  function saveLocal() {
    try {
      saveLocalProject(localStorage, {
        ...p,
        id: p.id!,
        calculations: mode,
      });
      setNotice(`“${p.name}” saved in this browser.`);
    } catch {
      setNotice(
        "This browser could not store the project. Use Export JSON to keep a copy.",
      );
    }
  }
  function signInWithDraft() {
    sessionStorage.setItem(
      "presim-oauth-draft",
      JSON.stringify({ ...p, calculations: mode }),
    );
    signIn("google");
  }
  async function saveAccount() {
    const r = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...p, calculations: mode }),
    });
    const data = await r.json();
    if (r.status === 401) return signInWithDraft();
    setNotice(r.ok ? "Project saved to your account." : data.error);
  }
  async function openAccount() {
    const r = await fetch("/api/projects");
    const data = await r.json();
    if (r.status === 401) return signInWithDraft();
    if (data.project) openProject(projectSchema.parse(data.project));
    else setNotice(data.error || "No saved project yet.");
  }

  function add(
    kind: (typeof kinds)[number],
    position?: { x: number; y: number },
  ) {
    setPanel("canvas");
    const block: Block = {
      id: crypto.randomUUID(),
      kind,
      name: blockDefinitions[kind].label,
      position: position ?? nextBlockPosition(p),
      spec: { basis: "kg/h" },
    };
    const plan = connectAddition(p, block);
    setChosenPort(undefined);
    if (plan.choices) {
      setPendingManual(block);
      return;
    }
    if (commit(plan.project) && plan.note) setNotice(plan.note);
  }

  function apply() {
    try {
      const preview = previewAction(p, proposal, chosenPort);
      if (preview.choices && chosenPort === undefined) return;
      commit(preview.project);
      setProposal(null);
      setChosenPort(undefined);
    } catch (e) {
      setNotice(String(e));
    }
  }
  let previewNotes: string[] = [];
  let proposedProject: Project | undefined;
  let connectionChoices: ConnectionChoice | undefined;
  const manualPlan = pendingManual
    ? connectAddition(p, pendingManual, undefined, chosenPort)
    : undefined;
  try {
    if (proposal) {
      const preview = previewAction(p, proposal, chosenPort);
      proposedProject = preview.project;
      previewNotes = preview.notes;
      connectionChoices = preview.choices;
      const after = calculate(preview.project);
      const affected = preview.project.blocks.filter(
        (b) => JSON.stringify(after[b.id]) !== JSON.stringify(results[b.id]),
      );
      previewNotes.push(
        ...affected.map(
          (b) =>
            `${b.name}: ${results[b.id]?.status || "new block"} → ${after[b.id]?.status}. ${after[b.id]?.message || ""}`,
        ),
      );
    }
  } catch (e) {
    previewNotes = [String(e)];
  }
  return (
    <main>
      <header>
        <div>
          <b className="logo">◈ PreSim</b>
          <span>PROCESS THINKING, MADE VISIBLE</span>
        </div>
        <nav>
          <button
            disabled={!history.length}
            onClick={() => {
              setFuture((f) => [...f, p]);
              const restored = history.at(-1)!;
              setP(restored);
              setHistory(history.slice(0, -1));
            }}
          >
            Undo
          </button>
          <button
            disabled={!future.length}
            onClick={() => {
              const restored = future.at(-1)!;
              setHistory((h) => [...h, p]);
              setFuture(future.slice(0, -1));
              setP(restored);
            }}
          >
            Redo
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  "Start a blank project? Save or export first to retain this project.",
                )
              ) {
                commit(blank());
                setStarted(false);
                select("");
              }
            }}
          >
            New
          </button>
          <button
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob(
                  [
                    JSON.stringify(
                      { ...p, id: undefined, calculations: mode },
                      null,
                      2,
                    ),
                  ],
                  {
                    type: "application/json",
                  },
                ),
              );
              a.download = "presim.json";
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            Export JSON
          </button>
          <label className="button">
            Import
            <input
              hidden
              type="file"
              accept=".json"
              onClick={(e) => {
                e.currentTarget.value = "";
              }}
              onChange={async (e) => {
                try {
                  const f = e.target.files?.[0];
                  if (f)
                    openProject({
                      ...projectSchema.parse(JSON.parse(await f.text())),
                      id: undefined,
                    });
                } catch (e) {
                  setNotice(String(e));
                }
              }}
            />
          </label>
          <button onClick={saveLocal}>Save</button>
          <button onClick={() => setShowProjects(true)}>Projects</button>
        </nav>
      </header>
      <section className="project-bar">
        <ProjectBrief
          name={p.name}
          brief={p.brief}
          editing={editingBrief}
          setEditing={setEditingBrief}
          aiReady={configuration.ai}
          onSave={(name, brief) => commit({ ...p, name, brief })}
        />
        <StageTracker calculating={mode} onChange={setMode} />
      </section>
      <div className="mobile-tabs">
        {["library", "canvas", "inspector"].map((tab) => (
          <button key={tab} onClick={() => setPanel(tab)}>
            {tab}
          </button>
        ))}
      </div>
      <section
        className={`workspace ${block || stream ? "with-inspector" : ""}`}
        data-panel={panel}
      >
        <aside className="bank">
          <div className="bank-scroll">
            <div className="ai ai-entry">
              <label className="eyebrow" htmlFor="unit-request">
                ADD OR CHANGE A UNIT
              </label>
              {configuration.ai === false && (
                <p className="incomplete">
                  AI setup needed: configure OPENAI_API_KEY on the server.
                </p>
              )}
              <textarea
                id="unit-request"
                ref={requestInput}
                placeholder="Enter here to add a unit… e.g. “Add a reactor after the feed that converts 80% of glycerol”"
                value={request}
                onChange={(e) => setRequest(e.target.value)}
              />
              <button
                className="primary-button"
                disabled={interpreting}
                onClick={async () => {
                  const submittedRequest = (
                    requestInput.current?.value ?? request
                  ).trim();
                  if (!submittedRequest) {
                    setNotice(
                      "Describe the process change before previewing it.",
                    );
                    return;
                  }
                  setRequest(submittedRequest);
                  setInterpreting(true);
                  setNotice("Interpreting request…");
                  try {
                    const r = await fetch("/api/interpret", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        request: submittedRequest,
                        project: p,
                        selected,
                      }),
                    });
                    const v = await r.json();
                    if (!r.ok) throw Error(v.error);
                    setConfiguration((c) => ({ ...c, ai: true }));
                    if (v.clarification) setNotice(v.clarification);
                    else {
                      setChosenPort(undefined);
                      setProposal(v.action);
                      setNotice(
                        "Review the proposed change before applying. Replacement retains all existing specifications; review compatibility in the inspector.",
                      );
                    }
                  } catch (e) {
                    setNotice(String(e));
                  } finally {
                    setInterpreting(false);
                  }
                }}
              >
                {interpreting ? "Preparing preview…" : "Preview change"}
              </button>
              <p className="muted">
                You review every change before it is applied.
              </p>
            </div>
            <div className="eyebrow">UNITS</div>
            <input
              className="bank-search"
              placeholder="Search units…"
              aria-label="Search units"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <div className="block-grid">
              {kinds
                .filter((k) => matchesSearch(k, search))
                .map((k) => (
                  <button
                    className="library block-tile"
                    key={k}
                    draggable
                    title={`Click to add, or drag onto the canvas: ${blockDefinitions[k].summary}`}
                    onDragStart={(e) => e.dataTransfer.setData("block", k)}
                    onClick={() => add(k)}
                  >
                    <span className="icon">{blockDefinitions[k].icon}</span>
                    <strong>{blockDefinitions[k].label}</strong>
                    <small>{blockDefinitions[k].summary}</small>
                  </button>
                ))}
            </div>
            <p className="muted">
              Click a unit or drag it onto the canvas. Drag from a right-hand
              handle to a left-hand handle to connect streams.
            </p>
            <ComponentEditor project={p} onApply={commit} onError={setNotice} />
            <p className="muted">
              Material balances only: no energy balances, thermodynamics or
              physical feasibility predictions.
            </p>
          </div>
          <ModeSwitch calculating={mode} onChange={setMode} />
        </aside>
        <article
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const k = e.dataTransfer.getData("block");
            if (kinds.includes(k as any) && flow.current)
              add(
                k as (typeof kinds)[number],
                flow.current.screenToFlowPosition({
                  x: e.clientX,
                  y: e.clientY,
                }),
              );
          }}
        >
          <div className="canvas-title">
            <span>
              {p.blocks.length} blocks · {p.streams.length} streams ·{" "}
              {mode ? "Calculating material balances" : "Design mode"}
            </span>
            {!showGetStarted && (
              <button type="button" onClick={() => toggleGetStarted(true)}>
                Get started
              </button>
            )}
          </div>
          {showGetStarted && (started || p.blocks.length > 0) && (
            <GetStarted
              project={p}
              calculating={mode}
              onHide={() => toggleGetStarted(false)}
              onEditBrief={() => setEditingBrief(true)}
            />
          )}
          <ReactFlow
            onInit={(instance) => {
              flow.current = instance;
            }}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={0.1}
            nodes={[
              ...shown.blocks.map((b) => ({
                id: b.id,
                position: b.position,
                style:
                  b.kind === "Separation"
                    ? {
                        width: Math.max(
                          170,
                          Math.ceil(separationOutletCount(p, b.id) / 2) * 56,
                        ),
                      }
                    : undefined,
                data: {
                  kind: b.kind,
                  inletCount: p.streams.filter((s) => s.target === b.id).length,
                  outlets:
                    b.kind === "Separation"
                      ? Array.from(
                          { length: separationOutletCount(p, b.id) },
                          (_, i) => ({
                            port: i + 1,
                            connected: p.streams.some(
                              (s) =>
                                s.source === b.id &&
                                !!s.target &&
                                outletAssignments(p, b.id)[s.id] === i + 1,
                            ),
                          }),
                        )
                      : undefined,
                  label: (
                    <div>
                      <small>
                        {blockDefinitions[b.kind].label.toUpperCase()}
                      </small>
                      <strong>{b.name}</strong>
                      {drafts[b.id] && (
                        <small className="unapplied">Unapplied edits</small>
                      )}
                      <button
                        type="button"
                        className={`node-status nodrag ${mode && results[b.id] ? statusClass(displayStatus(results[b.id])) : "diagram"}`}
                        aria-label={`Open specifications for ${b.name}: ${mode && results[b.id] ? displayStatus(results[b.id]) : "design"}`}
                      >
                        {mode && results[b.id]
                          ? displayStatus(results[b.id])
                          : "design"}
                      </button>
                    </div>
                  ),
                },
                type: "material",
              })),
              ...openStreamNodes(shown),
            ]}
            edges={p.streams.map((s) => ({
              ...s,
              target: s.target || openEndpointId(s.id),
              reconnectable: "target",
              targetHandle:
                p.blocks.find((b) => b.id === s.target)?.kind === "Mixer"
                  ? `inlet:${p.streams.filter((e) => e.target === s.target).findIndex((e) => e.id === s.id) + 1}`
                  : undefined,
              sourceHandle:
                p.blocks.find((b) => b.id === s.source)?.kind === "Separation"
                  ? `outlet:${outletAssignments(p, s.source)[s.id]}`
                  : undefined,
              type: "material",
              data: {
                offset:
                  p.streams.filter(
                    (e) => e.source === s.source && e.target === s.target,
                  ).length > 1
                    ? p.streams
                        .filter(
                          (e) => e.source === s.source && e.target === s.target,
                        )
                        .findIndex((e) => e.id === s.id) %
                        2 ===
                      0
                      ? -65
                      : 65
                    : 0,
              },
              label: s.name,
              markerEnd: { type: MarkerType.ArrowClosed },
              style: { stroke: "#527e8b", strokeWidth: 2 },
            }))}
            onConnect={(c) => {
              if (!p.blocks.some((b) => b.id === c.target)) return;
              commit(
                attachStream(
                  p,
                  c.source,
                  c.target,
                  c.sourceHandle?.startsWith("outlet:")
                    ? Number(c.sourceHandle.split(":")[1])
                    : undefined,
                ),
              );
            }}
            connectionRadius={28}
            onConnectEnd={(event, connection) => {
              if (
                connection.isValid ||
                reconnecting.current ||
                connection.fromHandle?.type !== "source"
              )
                return;
              const target = droppedNode(event);
              if (
                !p.blocks.some((b) => b.id === target && b.kind === "Mixer") ||
                !connection.fromNode ||
                connection.fromNode.id === target
              )
                return;
              commit(
                attachStream(
                  p,
                  connection.fromNode.id,
                  target!,
                  connection.fromHandle.id?.startsWith("outlet:")
                    ? Number(connection.fromHandle.id.split(":")[1])
                    : undefined,
                ),
              );
            }}
            onReconnectStart={() => {
              reconnecting.current = true;
            }}
            onReconnectEnd={(event, edge, handleType, connection) => {
              reconnecting.current = false;
              if (connection.isValid || handleType !== "target") return;
              const target = droppedNode(event);
              if (
                !p.blocks.some((b) => b.id === target && b.kind === "Mixer") ||
                edge.source === target
              )
                return;
              commit({
                ...p,
                streams: p.streams.map((s) =>
                  s.id === edge.id ? { ...s, target: target! } : s,
                ),
              });
            }}
            onReconnect={(edge, connection) => {
              if (!p.blocks.some((b) => b.id === connection.target)) return;
              commit({
                ...p,
                streams: p.streams.map((s) =>
                  s.id === edge.id ? { ...s, target: connection.target } : s,
                ),
              });
            }}
            edgesReconnectable={true}
            onNodesChange={(changes) => {
              const moving: Positions = {};
              for (const c of changes)
                if (c.type === "position" && c.dragging && c.position)
                  moving[c.id] = c.position;
              if (Object.keys(moving).length)
                setDragging((d) => ({ ...d, ...moving }));
            }}
            onNodeDragStop={(_, _node, nodes) => {
              const final: Positions = { ...dragging };
              for (const n of nodes) final[n.id] = n.position;
              setDragging({});
              const next = movedProject(p, final);
              if (next) commit(next);
            }}
            onNodeClick={(event, n) => {
              const open = p.streams.find((s) => openEndpointId(s.id) === n.id);
              select(open?.id || n.id);
              const badge = (event.target as HTMLElement).closest(
                ".node-status",
              );
              setGuideId(!open && badge ? n.id : null);
              setPanel("inspector");
            }}
            onEdgeClick={(_, e) => {
              select(e.id);
              setGuideId(null);
              setPanel("inspector");
            }}
          >
            <Background gap={24} color="#d9e2e6" />
            <Controls />
          </ReactFlow>
          {!p.blocks.length && !started && (
            <div className="empty setup">
              <h1>From an idea to a process.</h1>
              <p>Do you want PreSim to calculate material balances?</p>
              <div className="setup-choices">
                <button onClick={() => start(false)}>
                  <strong>Design only</strong>
                  Draw and label the process. No flow rates or complete
                  specifications needed.
                </button>
                <button onClick={() => start(true)}>
                  <strong>With material balances</strong>
                  Calculate flows from your specifications and see what is still
                  missing.
                </button>
              </div>
              <p>
                You can switch at any time with the Design / Calculate switch, or{" "}
                <button
                  className="link-button"
                  onClick={() =>
                    openProject({ ...example, calculations: true })
                  }
                >
                  explore an example
                </button>
                .
              </p>
            </div>
          )}
          {!p.blocks.length && started && (
            <div className="empty">
              <h1>Add your first feed.</h1>
              <p>Use the units on the left, or start here.</p>
              <button onClick={() => add("Feed")}>+ Add a feed</button>
            </div>
          )}
        </article>
        <aside
          className="properties"
          style={{ display: block || stream ? undefined : "none" }}
        >
          <div className="panel-heading">
            <div className="eyebrow">
              {block
                ? blockDefinitions[block.kind].label.toUpperCase()
                : "MATERIAL STREAM"}
            </div>
            <button
              aria-label="Close properties"
              onClick={() => {
                select("");
                setPanel("canvas");
              }}
            >
              Close ×
            </button>
          </div>
          <h2>{block?.name || stream?.name}</h2>
          {block && (
            <BlockPanel
              key={block.id + block.name + JSON.stringify(block.spec)}
              block={block}
              project={p}
              calculating={mode}
              onApply={(next) => {
                const ok = commit(next);
                if (ok) setDrafts((d) => clearDraft(d, block.id));
                return ok;
              }}
              drafts={drafts}
              onDraft={(name, spec) =>
                setDrafts((d) => updateDrafts(d, block, name, spec))
              }
              onDiscard={() => setDrafts((d) => clearDraft(d, block.id))}
              onGuide={() => setGuideId(block.id)}
              onDelete={() => {
                setDrafts((d) => clearDraft(d, block.id));
                commit(removeBlock(p, block.id));
                select("");
                setPanel("canvas");
              }}
            />
          )}
          {stream && (
            <>
              <label>
                Name
                <input
                  value={stream.name}
                  onChange={(e) =>
                    commit({
                      ...p,
                      streams: p.streams.map((s) =>
                        s.id === selected ? { ...s, name: e.target.value } : s,
                      ),
                    })
                  }
                />
              </label>
              <button
                disabled={!stream.target}
                onClick={() => {
                  commit({
                    ...p,
                    streams: p.streams.map((s) =>
                      s.id === selected ? { ...s, target: undefined } : s,
                    ),
                  });
                  select("");
                }}
              >
                {stream.target ? "Disconnect destination" : "Open outlet"}
              </button>
              <p className="muted">
                Material flow is calculated from the upstream block. Stream
                conditions below are recorded declarations.
              </p>
              {(["temperature", "pressure"] as const).map((key) => (
                <label key={key}>
                  {key === "temperature"
                    ? "Temperature (°C)"
                    : "Pressure (bar absolute)"}
                  <input
                    type="number"
                    step="any"
                    value={stream.conditions?.[key] ?? ""}
                    onChange={(e) =>
                      commit({
                        ...p,
                        streams: p.streams.map((s) =>
                          s.id === selected
                            ? {
                                ...s,
                                conditions: {
                                  ...s.conditions,
                                  [key]:
                                    e.target.value === ""
                                      ? undefined
                                      : Number(e.target.value),
                                },
                              }
                            : s,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <label>
                Declared phase
                <select
                  value={stream.conditions?.phase || "unknown"}
                  onChange={(e) =>
                    commit({
                      ...p,
                      streams: p.streams.map((s) =>
                        s.id === selected
                          ? {
                              ...s,
                              conditions: {
                                ...s.conditions,
                                phase: e.target.value as NonNullable<
                                  Project["streams"][number]["conditions"]
                                >["phase"],
                              },
                            }
                          : s,
                      ),
                    })
                  }
                >
                  {["unknown", "liquid", "vapor", "solid", "multiphase"].map(
                    (phase) => (
                      <option key={phase}>{phase}</option>
                    ),
                  )}
                </select>
              </label>
            </>
          )}
          {stream && mode && <BalanceResult result={results[stream.id]} />}
        </aside>
      </section>
      {guideId && p.blocks.find((b) => b.id === guideId) && (
        <BlockGuide
          key={guideId}
          block={p.blocks.find((b) => b.id === guideId)!}
          project={p}
          onApply={commit}
          onClose={() => setGuideId(null)}
          onReview={(action) => {
            setGuideId(null);
            setChosenPort(undefined);
            setProposal(action);
          }}
          onReplace={(kind) => {
            setGuideId(null);
            setProposal({ type: "replace", id: guideId, kind });
          }}
          onDelete={() => {
            commit(removeBlock(p, guideId));
            setGuideId(null);
            select("");
          }}
        />
      )}
      {showProjects && (
        <ProjectsDialog
          accountReady={configuration.save}
          onOpen={(id) => {
            try {
              if (openProject(loadLocalProject(localStorage, id)))
                setShowProjects(false);
            } catch (e) {
              setNotice((e as Error).message);
            }
          }}
          onSaveAccount={() => void saveAccount()}
          onOpenAccount={() => void openAccount()}
          onClose={() => setShowProjects(false)}
        />
      )}
      {pendingManual && manualPlan?.choices && (
        <div className="modal-backdrop">
          <div
            className="action-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Choose upstream outlet"
          >
            <h2>Connect {pendingManual.name}</h2>
            <label>
              Output from {manualPlan.choices.name}
              <select
                value={chosenPort ?? ""}
                onChange={(e) =>
                  setChosenPort(
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
              >
                <option value="">Choose an outlet</option>
                {manualPlan.choices.ports.map((port) => (
                  <option key={port} value={port}>
                    Outlet {port}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={chosenPort === undefined}
              onClick={() => {
                if (commit(manualPlan.project)) {
                  setNotice(manualPlan.note);
                  setPendingManual(null);
                  setChosenPort(undefined);
                }
              }}
            >
              Add and connect
            </button>
            <button
              onClick={() => {
                setPendingManual(null);
                setChosenPort(undefined);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {proposal !== null && (
        <div className="modal-backdrop">
          <form
            className="action-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Proposed process change"
            onKeyDown={(e) => {
              if (e.key === "Escape") setProposal(null);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <h2>Review proposed change</h2>
            <ActionReview
              action={proposal}
              project={p}
              preview={proposedProject}
              onChange={setProposal}
            />
            {previewNotes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
            {connectionChoices && (
              <label>
                Connect from {connectionChoices.name}
                <select
                  value={chosenPort ?? ""}
                  onChange={(e) =>
                    setChosenPort(
                      e.target.value ? Number(e.target.value) : undefined,
                    )
                  }
                >
                  <option value="">Choose an outlet</option>
                  {connectionChoices.ports.map((port) => (
                    <option key={port} value={port}>
                      Outlet {port}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="action-footer">
              <button
                disabled={!!connectionChoices && chosenPort === undefined}
                type="submit"
              >
                Apply change
              </button>
              <button type="button" onClick={() => setProposal(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
      {notice && (
        <div role="status" className="toast" onClick={() => setNotice("")}>
          {notice} <b>×</b>
        </div>
      )}
    </main>
  );
}
