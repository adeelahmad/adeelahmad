import React, { useRef, useState } from "react";

interface Pt { x: number; y: number }
interface SelectionBoxProps {
  /** Screen positions (inside the canvas) and radii of the drawn nodes. */
  points: () => { id: string; x: number; y: number; r: number }[];
  /** additive: shift, cmd or ctrl was held. A click without a drag passes the node under the pointer, if any. */
  onSelect: (ids: string[], additive: boolean) => void;
}

const DRAG_PX = 4;

function inPolygon(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Select mode overlay: drag for a box, Alt+drag for a lasso, click to pick one node. */
export default function SelectionBox({ points, onSelect }: SelectionBoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<Pt[] | null>(null);
  const [lasso, setLasso] = useState(false);
  const local = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const finish = (e: React.MouseEvent) => {
    if (!path) return;
    const end = local(e);
    const start = path[0];
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    setPath(null);
    const pts = points();
    if (Math.hypot(end.x - start.x, end.y - start.y) < DRAG_PX) {
      const hit = pts.filter(p => Math.hypot(p.x - end.x, p.y - end.y) <= p.r + 4)
        .sort((a, b) => Math.hypot(a.x - end.x, a.y - end.y) - Math.hypot(b.x - end.x, b.y - end.y))[0];
      onSelect(hit ? [hit.id] : [], additive);
      return;
    }
    const poly = lasso ? [...path, end] : null;
    const [x0, x1] = [Math.min(start.x, end.x), Math.max(start.x, end.x)];
    const [y0, y1] = [Math.min(start.y, end.y), Math.max(start.y, end.y)];
    onSelect(pts.filter(p => (poly ? inPolygon(p, poly) : p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)).map(p => p.id), additive);
  };

  const d = path && (lasso
    ? `M${path.map(p => `${p.x},${p.y}`).join("L")}Z`
    : null);
  const box = path && !lasso && path.length > 1 ? {
    x: Math.min(path[0].x, path[path.length - 1].x), y: Math.min(path[0].y, path[path.length - 1].y),
    w: Math.abs(path[path.length - 1].x - path[0].x), h: Math.abs(path[path.length - 1].y - path[0].y),
  } : null;

  return (
    <div ref={ref} data-selection-box className="absolute inset-0 z-[5] cursor-crosshair"
      onMouseDown={e => { if (e.button !== 0) return; e.stopPropagation(); setLasso(e.altKey); setPath([local(e)]); }}
      onMouseMove={e => { if (!path) return; const p = local(e); setPath(lasso ? [...path, p] : [path[0], p]); }}
      onMouseUp={finish}
      onMouseLeave={() => setPath(null)}
      onClick={e => e.stopPropagation()}>
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {d && <path d={d} fill="rgba(79,70,229,0.08)" stroke="#4f46e5" strokeDasharray="4 3" />}
        {box && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="rgba(79,70,229,0.08)" stroke="#4f46e5" strokeDasharray="4 3" />}
      </svg>
    </div>
  );
}
