"use client";
import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

export interface MarginValues {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

type DragEdge = "left" | "right" | "top" | "bottom" | null;

const clampMm = (v: number) => Math.max(5, Math.min(50, Math.round(v)));

export function PbdMarginRuler({
  paperWidthMm,
  paperHeightMm,
  margins,
  onChange,
  onReset,
  children
}: {
  paperWidthMm: number;
  paperHeightMm: number;
  margins: MarginValues;
  onChange: (next: MarginValues) => void;
  onReset: () => void;
  children: React.ReactNode;
}) {
  const hTrackRef = useRef<HTMLDivElement>(null);
  const vTrackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<DragEdge>(null);

  const leftPct = Math.min(45, (margins.left / paperWidthMm) * 100);
  const rightPct = Math.min(45, (margins.right / paperWidthMm) * 100);
  const topPct = Math.min(40, (margins.top / paperHeightMm) * 100);
  const bottomPct = Math.min(40, (margins.bottom / paperHeightMm) * 100);

  const hTicks = Array.from({ length: Math.floor(paperWidthMm / 10) + 1 }, (_, i) => i);
  const vTicks = Array.from({ length: Math.min(18, Math.floor(paperHeightMm / 20) + 1) }, (_, i) => i * 2);

  function startHorizontal(edge: "left" | "right", e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(edge);
  }

  function moveHorizontal(edge: "left" | "right", e: React.PointerEvent<HTMLButtonElement>) {
    if (dragging !== edge || !hTrackRef.current) return;
    const rect = hTrackRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const rel = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    if (edge === "left") {
      onChange({ ...margins, left: clampMm((rel / rect.width) * paperWidthMm) });
    } else {
      onChange({ ...margins, right: clampMm(((rect.width - rel) / rect.width) * paperWidthMm) });
    }
  }

  function startVertical(edge: "top" | "bottom", e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(edge);
  }

  function moveVertical(edge: "top" | "bottom", e: React.PointerEvent<HTMLButtonElement>) {
    if (dragging !== edge || !vTrackRef.current) return;
    const rect = vTrackRef.current.getBoundingClientRect();
    if (!rect.height) return;
    const rel = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    if (edge === "top") {
      onChange({ ...margins, top: clampMm((rel / rect.height) * paperHeightMm) });
    } else {
      onChange({ ...margins, bottom: clampMm(((rect.height - rel) / rect.height) * paperHeightMm) });
    }
  }

  function stopDrag(e: React.PointerEvent<HTMLButtonElement>) {
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    setDragging(null);
  }

  return (
    <div className={`pbd-ruler-shell${dragging ? " is-dragging" : ""}`}>
      {/* Quick numeric margin bar */}
      <div className="pbd-ruler-meta">
        <div className="pbd-ruler-inputs" aria-label="Pengaturan margin kertas dalam milimeter">
          <span className="pbd-ruler-tag">Margin (mm):</span>
          <label>
            Atas
            <input
              type="number"
              min={5}
              max={50}
              value={margins.top}
              onChange={e => onChange({ ...margins, top: clampMm(Number(e.target.value) || 15) })}
            />
          </label>
          <label>
            Bawah
            <input
              type="number"
              min={5}
              max={50}
              value={margins.bottom}
              onChange={e => onChange({ ...margins, bottom: clampMm(Number(e.target.value) || 15) })}
            />
          </label>
          <label>
            Kiri
            <input
              type="number"
              min={5}
              max={50}
              value={margins.left}
              onChange={e => onChange({ ...margins, left: clampMm(Number(e.target.value) || 15) })}
            />
          </label>
          <label>
            Kanan
            <input
              type="number"
              min={5}
              max={50}
              value={margins.right}
              onChange={e => onChange({ ...margins, right: clampMm(Number(e.target.value) || 15) })}
            />
          </label>
        </div>
        <button type="button" className="button tiny secondary" onClick={onReset} title="Kembalikan margin ke 15 mm">
          <RotateCcw size={12} />Reset
        </button>
      </div>

      {/* Horizontal Top Ruler */}
      <div className="pbd-ruler-top-row">
        <div className="pbd-ruler-corner" aria-hidden="true">cm</div>
        <div ref={hTrackRef} className="pbd-ruler-h" aria-label="Penggaris margin kiri dan kanan">
          <div className="pbd-ruler-shade" style={{ left: 0, width: `${leftPct}%` }} />
          <div className="pbd-ruler-shade" style={{ right: 0, width: `${rightPct}%` }} />
          {hTicks.map(cm => (
            <span
              key={cm}
              className="pbd-tick-h"
              style={{ left: `${(cm * 10 / paperWidthMm) * 100}%` }}
            >
              {cm % 2 === 0 && cm > 0 && cm < Math.floor(paperWidthMm / 10) ? <b>{cm}</b> : null}
            </span>
          ))}
          <button
            type="button"
            className="pbd-handle-h is-left"
            style={{ left: `${leftPct}%` }}
            title={`Geser margin kiri (${margins.left} mm)`}
            aria-label={`Geser margin kiri, saat ini ${margins.left} mm`}
            onPointerDown={e => startHorizontal("left", e)}
            onPointerMove={e => moveHorizontal("left", e)}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
          >
            <span className="pbd-handle-tip">{(margins.left / 10).toFixed(1)}</span>
          </button>
          <button
            type="button"
            className="pbd-handle-h is-right"
            style={{ right: `${rightPct}%` }}
            title={`Geser margin kanan (${margins.right} mm)`}
            aria-label={`Geser margin kanan, saat ini ${margins.right} mm`}
            onPointerDown={e => startHorizontal("right", e)}
            onPointerMove={e => moveHorizontal("right", e)}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
          >
            <span className="pbd-handle-tip">{(margins.right / 10).toFixed(1)}</span>
          </button>
        </div>
      </div>

      {/* Main Preview Body + Left Vertical Ruler */}
      <div className="pbd-ruler-main-row">
        <div ref={vTrackRef} className="pbd-ruler-v" aria-label="Penggaris margin atas dan bawah">
          <div className="pbd-ruler-shade-v" style={{ top: 0, height: `${topPct}%` }} />
          <div className="pbd-ruler-shade-v" style={{ bottom: 0, height: `${bottomPct}%` }} />
          {vTicks.map(cm => (
            <span
              key={cm}
              className="pbd-tick-v"
              style={{ top: `${Math.min(100, (cm * 10 / paperHeightMm) * 100)}%` }}
            >
              {cm % 4 === 0 && cm > 0 ? <b>{cm}</b> : null}
            </span>
          ))}
          <button
            type="button"
            className="pbd-handle-v is-top"
            style={{ top: `${topPct}%` }}
            title={`Geser margin atas (${margins.top} mm)`}
            aria-label={`Geser margin atas, saat ini ${margins.top} mm`}
            onPointerDown={e => startVertical("top", e)}
            onPointerMove={e => moveVertical("top", e)}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
          >
            <span className="pbd-handle-tip">{(margins.top / 10).toFixed(1)}</span>
          </button>
          <button
            type="button"
            className="pbd-handle-v is-bottom"
            style={{ bottom: `${bottomPct}%` }}
            title={`Geser margin bawah (${margins.bottom} mm)`}
            aria-label={`Geser margin bawah, saat ini ${margins.bottom} mm`}
            onPointerDown={e => startVertical("bottom", e)}
            onPointerMove={e => moveVertical("bottom", e)}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
          >
            <span className="pbd-handle-tip">{(margins.bottom / 10).toFixed(1)}</span>
          </button>
        </div>

        <div className="pbd-ruler-canvas">
          {children}
          {dragging === "left" && <div className="pbd-guide-v" style={{ left: `${leftPct}%` }} />}
          {dragging === "right" && <div className="pbd-guide-v" style={{ right: `${rightPct}%` }} />}
          {dragging === "top" && <div className="pbd-guide-h" style={{ top: `${topPct}%` }} />}
          {dragging === "bottom" && <div className="pbd-guide-h" style={{ bottom: `${bottomPct}%` }} />}
        </div>
      </div>
    </div>
  );
}
