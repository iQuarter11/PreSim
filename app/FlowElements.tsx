"use client";
import { useEffect } from "react";
import {
  useUpdateNodeInternals,
  Handle,
  Position,
  NodeProps,
  BaseEdge,
  EdgeLabelRenderer,
  EdgeProps,
} from "@xyflow/react";
export function MaterialNode({ id, data }: NodeProps) {
  const outlets = data.outlets as
    { port: number; connected: boolean }[] | undefined;
  const count = outlets?.length || 0;
  const inletCount =
    data.kind === "Mixer" ? Math.max(2, Number(data.inletCount || 0) + 1) : 0;
  const update = useUpdateNodeInternals();
  useEffect(() => {
    update(id);
  }, [id, count, inletCount, update]);
  return (
    <>
      {data.kind !== "Feed" && data.kind !== "Mixer" && (
        <Handle type="target" position={Position.Left} />
      )}
      {Array.from({ length: inletCount }, (_, i) => {
        const right = i % 2 === 0;
        const group = right
          ? Math.ceil(inletCount / 2)
          : Math.floor(inletCount / 2);
        const fraction = (Math.floor(i / 2) + 1) / (group + 1);
        return (
          <Handle
            key={i}
            id={`inlet:${i + 1}`}
            type="target"
            position={right ? Position.Right : Position.Top}
            style={
              right
                ? { top: `${fraction * 60}%` }
                : { left: `${fraction * 100}%` }
            }
            aria-label={`Mixer inlet ${i + 1} (${right ? "right" : "top"})`}
          />
        );
      })}
      <div
        style={
          outlets
            ? {
                minHeight: 110,
                paddingTop: 18,
                paddingBottom: 18,
              }
            : undefined
        }
      >
        {data.label as React.ReactNode}
      </div>
      {outlets?.map(({ port, connected }) => {
        const top = port % 2 === 1;
        const group = top ? Math.ceil(count / 2) : Math.floor(count / 2);
        const left = `${(Math.ceil(port / 2) / (group + 1)) * 100}%`;
        return (
          <div key={port}>
            <span
              className="outlet-label"
              style={{
                left,
                right: "auto",
                top: top ? 8 : "auto",
                bottom: top ? "auto" : 8,
                transform: "translateX(-50%)",
              }}
            >
              Out {port}
            </span>
            <Handle
              id={`outlet:${port}`}
              type="source"
              position={top ? Position.Top : Position.Bottom}
              style={{ left }}
              isConnectable={!connected}
              aria-label={`Outlet ${port} (${top ? "top" : "bottom"})`}
            />
          </div>
        );
      })}
      {data.kind !== "Product" && !outlets && (
        <Handle
          type="source"
          position={Position.Right}
          style={data.kind === "Mixer" ? { top: "80%" } : undefined}
          aria-label={data.kind === "Mixer" ? "Mixer outlet" : undefined}
        />
      )}
    </>
  );
}
export function MaterialEdge({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetPosition,
  targetX,
  targetY,
  markerEnd,
  label,
  data,
}: EdgeProps) {
  const offset = Number(data?.offset || 0);
  const vector = (position: Position) =>
    position === Position.Top
      ? [0, -80]
      : position === Position.Bottom
        ? [0, 80]
        : position === Position.Left
          ? [-80, 0]
          : [80, 0];
  const sv = vector(sourcePosition),
    tv = vector(targetPosition);
  const c1 = [sourceX + sv[0], sourceY + sv[1] + offset],
    c2 = [targetX + tv[0], targetY + tv[1] + offset];
  const path = `M ${sourceX} ${sourceY} C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${targetX} ${targetY}`;
  const labelX = (sourceX + 3 * c1[0] + 3 * c2[0] + targetX) / 8,
    labelY = (sourceY + 3 * c1[1] + 3 * c2[1] + targetY) / 8;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{ stroke: "#527e8b", strokeWidth: 2 }}
      />
      <EdgeLabelRenderer>
        <div
          className="stream-label"
          style={{
            position: "absolute",
            transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: "none",
          }}
        >
          {label}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
function OpenOutlet({ data }: NodeProps) {
  const position =
    data.direction === "top"
      ? Position.Top
      : data.direction === "bottom"
        ? Position.Bottom
        : Position.Left;
  return (
    <div
      className="open-outlet"
      title="Open outlet — drag the teal handle to connect downstream equipment"
    >
      <Handle type="target" position={position} isConnectable={false} />
      <Handle
        type="source"
        position={
          position === Position.Left
            ? Position.Right
            : position === Position.Top
              ? Position.Bottom
              : Position.Top
        }
        aria-label="Connect open outlet"
      />
      <span>Open outlet</span>
    </div>
  );
}
export const nodeTypes = { material: MaterialNode, openOutlet: OpenOutlet };
export const edgeTypes = { material: MaterialEdge };
