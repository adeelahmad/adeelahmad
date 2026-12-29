import React, { useEffect, useMemo, useRef } from "react";
import ForceGraph3D from "react-force-graph-3d";
import SpriteText from "three-spritetext";

// The same graph in 3D: same nodes, colours, selection, path and labels as the 2D canvas. Drag to turn it,
// scroll to zoom, click a node to select it. Adeel stays fixed at the middle.

export type Node3D = { id: string; name: string; type: string; degree: number; color: string; label: boolean; ring?: string };
export type Link3D = { source: string; target: string; key: string; strong: boolean; color: string };

interface Props {
  width: number;
  height: number;
  nodes: Node3D[];
  links: Link3D[];
  focusId: string | null;
  onClick: (id: string) => void;
  onRightClick: (id: string, x: number, y: number) => void;
}

export default function Graph3D({ width, height, nodes, links, focusId, onClick, onRightClick }: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fg = useRef<any>(null);
  const cache = useRef(new Map<string, { id: string } & Record<string, unknown>>());
  // Keep node objects across renders so positions survive a change of colour or selection.
  const data = useMemo(() => {
    const ns = nodes.map(n => {
      const o = cache.current.get(n.id) ?? { id: n.id };
      Object.assign(o, n);
      if (n.id === "me") Object.assign(o, { fx: 0, fy: 0, fz: 0 });
      cache.current.set(n.id, o);
      return o;
    });
    return { nodes: ns, links: links.map(l => ({ ...l })) };
    // Structure only; colours are read through the accessors below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.map(n => n.id).join("|"), links.map(l => l.key).join("|")]);
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const linkBy = useMemo(() => new Map(links.map(l => [l.key, l])), [links]);

  const fitted = useRef(false);
  useEffect(() => {
    fitted.current = false;
    // A first fit while it still moves; the engine-stop fit settles it.
    const t = setTimeout(() => fg.current?.zoomToFit(500, 10), 1500);
    return () => clearTimeout(t);
  }, [data]);
  useEffect(() => {
    if (!focusId || !fg.current) return;
    const n = cache.current.get(focusId) as { x?: number; y?: number; z?: number } | undefined;
    if (n?.x === undefined) return;
    const d = 160, r = Math.hypot(n.x, n.y ?? 0, n.z ?? 0) || 1;
    fg.current.cameraPosition({ x: n.x * (1 + d / r), y: (n.y ?? 0) * (1 + d / r), z: (n.z ?? 0) * (1 + d / r) + (r < 1 ? d : 0) }, n, 900);
  }, [focusId]);

  return (
    <ForceGraph3D
      ref={fg}
      width={width}
      height={height}
      graphData={data}
      backgroundColor="#ffffff"
      showNavInfo={false}
      nodeId="id"
      nodeRelSize={4}
      nodeVal={(n: { id: string }) => 1 + Math.sqrt(byId.get(n.id)?.degree ?? 0) * 1.6}
      nodeColor={(n: { id: string }) => byId.get(n.id)?.color ?? "#94a3b8"}
      nodeOpacity={0.95}
      nodeLabel={(n: { id: string }) => { const x = byId.get(n.id); return x ? `${x.name} (${x.type})` : ""; }}
      nodeThreeObjectExtend
      nodeThreeObject={(n: { id: string }) => {
        const x = byId.get(n.id);
        if (!x?.label) return undefined as unknown as object;
        const t = new SpriteText(x.name, x.id === "me" ? 20 : 12, x.ring ?? "#1f2937");
        t.backgroundColor = "rgba(255,255,255,0.8)";
        t.padding = 1;
        t.borderRadius = 2;
        (t as unknown as { position: { y: number } }).position.y = 6 + Math.sqrt(x.degree);
        return t;
      }}
      linkColor={(l: { key: string }) => linkBy.get(l.key)?.color ?? "rgba(148,163,184,0.5)"}
      linkWidth={(l: { key: string }) => (linkBy.get(l.key)?.strong ? 2.2 : 0)}
      linkOpacity={0.45}
      onNodeClick={(n: { id: string }) => onClick(n.id)}
      onNodeRightClick={(n: { id: string }, e: MouseEvent) => onRightClick(n.id, e.offsetX, e.offsetY)}
      cooldownTicks={180}
      onEngineStop={() => { if (!fitted.current) { fitted.current = true; fg.current?.zoomToFit(700, 10, (n: { id: string }) => (byId.get(n.id)?.degree ?? 0) >= 3); } }}
    />
  );
}
