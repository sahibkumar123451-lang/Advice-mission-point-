import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  SHAPE_COLORS,
  makeNoteId,
  type NoteShapeItem,
} from '../../utils/selfNotesLogic';

interface ShapesLayerProps {
  shapes: NoteShapeItem[];
  zoom: number;
  selectedShapeId: string | null;
  readOnly?: boolean;
  onSelectShape?: (shapeId: string | null) => void;
  onUpdateShapes?: (nextShapes: NoteShapeItem[], commitHistory: boolean) => void;
}

type DragMode =
  | { kind: 'move'; startX: number; startY: number; orig: NoteShapeItem }
  | {
      kind: 'resize';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      orig: NoteShapeItem;
    }
  | {
      kind: 'rotate';
      centerX: number;
      centerY: number;
      orig: NoteShapeItem;
    };

function renderShapeSvg(shape: NoteShapeItem) {
  const { shapeType, width, height, color, strokeWidth } = shape;
  const pad = Math.max(4, strokeWidth * 2);
  const w = Math.max(12, width - pad * 2);
  const h = Math.max(12, height - pad * 2);

  if (shapeType === 'rectangle') {
    return (
      <rect
        x={pad}
        y={pad}
        width={w}
        height={h}
        rx={3}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (shapeType === 'circle') {
    return (
      <ellipse
        cx={width / 2}
        cy={height / 2}
        rx={w / 2}
        ry={h / 2}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (shapeType === 'triangle') {
    const pts = `${width / 2},${pad} ${width - pad},${height - pad} ${pad},${height - pad}`;
    return (
      <polygon
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    );
  }
  if (shapeType === 'line') {
    return (
      <line
        x1={pad}
        y1={height / 2}
        x2={width - pad}
        y2={height / 2}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
  }
  // Arrow Pointer
  const midY = height / 2;
  const headSize = Math.min(18, Math.max(10, w * 0.25));
  const x2 = width - pad;
  return (
    <g stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={pad} y1={midY} x2={x2} y2={midY} />
      <polyline points={`${x2 - headSize},${midY - headSize * 0.65} ${x2},${midY} ${x2 - headSize},${midY + headSize * 0.65}`} />
    </g>
  );
}

export function ShapesLayer({
  shapes,
  zoom,
  selectedShapeId,
  readOnly = false,
  onSelectShape,
  onUpdateShapes,
}: ShapesLayerProps) {
  const [dragState, setDragState] = useState<{
    shapeId: string;
    mode: DragMode;
  } | null>(null);

  const latestShapesRef = useRef<NoteShapeItem[]>(shapes);
  latestShapesRef.current = shapes;

  useEffect(() => {
    if (!dragState || readOnly || !onUpdateShapes) return;

    const handlePointerMove = (e: PointerEvent) => {
      const safeZoom = Math.max(0.2, zoom);
      const { shapeId, mode } = dragState;
      const dx = (e.clientX - (mode.kind === 'rotate' ? 0 : mode.startX)) / safeZoom;
      const dy = (e.clientY - (mode.kind === 'rotate' ? 0 : mode.startY)) / safeZoom;

      const updated = latestShapesRef.current.map((s) => {
        if (s.id !== shapeId) return s;
        if (mode.kind === 'move') {
          return {
            ...s,
            x: Math.max(0, Math.round(mode.orig.x + dx)),
            y: Math.max(0, Math.round(mode.orig.y + dy)),
          };
        }
        if (mode.kind === 'resize') {
          let { x, y, width, height } = mode.orig;
          const minSize = 24;
          if (mode.corner === 'se') {
            width = Math.max(minSize, Math.round(mode.orig.width + dx));
            height = Math.max(minSize, Math.round(mode.orig.height + dy));
          } else if (mode.corner === 'sw') {
            const newW = Math.max(minSize, Math.round(mode.orig.width - dx));
            x = Math.round(mode.orig.x + (mode.orig.width - newW));
            width = newW;
            height = Math.max(minSize, Math.round(mode.orig.height + dy));
          } else if (mode.corner === 'ne') {
            width = Math.max(minSize, Math.round(mode.orig.width + dx));
            const newH = Math.max(minSize, Math.round(mode.orig.height - dy));
            y = Math.round(mode.orig.y + (mode.orig.height - newH));
            height = newH;
          } else if (mode.corner === 'nw') {
            const newW = Math.max(minSize, Math.round(mode.orig.width - dx));
            const newH = Math.max(minSize, Math.round(mode.orig.height - dy));
            x = Math.round(mode.orig.x + (mode.orig.width - newW));
            y = Math.round(mode.orig.y + (mode.orig.height - newH));
            width = newW;
            height = newH;
          }
          return { ...s, x: Math.max(0, x), y: Math.max(0, y), width, height };
        }
        // Rotate around screen center
        const angleRad = Math.atan2(
          e.clientY - mode.centerY,
          e.clientX - mode.centerX,
        );
        const angleDeg = Math.round((angleRad * 180) / Math.PI) + 90;
        return { ...s, rotation: ((angleDeg + 180) % 360) - 180 };
      });

      onUpdateShapes(updated, false);
    };

    const handlePointerUp = () => {
      onUpdateShapes(latestShapesRef.current, true);
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, zoom, readOnly, onUpdateShapes]);

  const mutateShape = (
    shapeId: string,
    patch: Partial<NoteShapeItem>,
    commit = true,
  ) => {
    if (!onUpdateShapes) return;
    onUpdateShapes(
      shapes.map((s) => (s.id === shapeId ? { ...s, ...patch } : s)),
      commit,
    );
  };

  const duplicateShape = (shape: NoteShapeItem) => {
    if (!onUpdateShapes) return;
    const copy: NoteShapeItem = {
      ...shape,
      id: makeNoteId('shp'),
      x: shape.x + 20,
      y: shape.y + 20,
    };
    onUpdateShapes([...shapes, copy], true);
    onSelectShape?.(copy.id);
  };

  const deleteShape = (shapeId: string) => {
    if (!onUpdateShapes) return;
    onUpdateShapes(
      shapes.filter((s) => s.id !== shapeId),
      true,
    );
    if (selectedShapeId === shapeId) {
      onSelectShape?.(null);
    }
  };

  if (shapes.length === 0) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none z-20 overflow-visible"
      aria-label="Page shapes layer"
    >
      {shapes.map((shape) => {
        const isSelected = !readOnly && selectedShapeId === shape.id;

        return (
          <div
            key={shape.id}
            tabIndex={readOnly ? -1 : 0}
            data-shape-id={shape.id}
            onClick={(e) => {
              if (readOnly) return;
              e.stopPropagation();
              onSelectShape?.(shape.id);
            }}
            onKeyDown={(e) => {
              if (readOnly || !isSelected) return;
              const step = e.shiftKey ? 10 : 2;
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                mutateShape(shape.id, { x: Math.max(0, shape.x - step) });
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                mutateShape(shape.id, { x: shape.x + step });
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                mutateShape(shape.id, { y: Math.max(0, shape.y - step) });
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                mutateShape(shape.id, { y: shape.y + step });
              } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                deleteShape(shape.id);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onSelectShape?.(null);
              }
            }}
            className={`absolute pointer-events-auto focus:outline-none ${
              readOnly ? '' : 'cursor-move'
            }`}
            style={{
              left: `${shape.x}px`,
              top: `${shape.y}px`,
              width: `${shape.width}px`,
              height: `${shape.height}px`,
              touchAction: readOnly ? 'auto' : 'none',
            }}
          >
            {/* Rotated Shape Visual Box */}
            <div
              className={`w-full h-full relative ${
                isSelected ? 'ring-1.5 ring-blue-600 rounded-xs' : ''
              }`}
              style={{ transform: `rotate(${shape.rotation}deg)` }}
              onPointerDown={(e) => {
                if (readOnly) return;
                e.stopPropagation();
                onSelectShape?.(shape.id);
                setDragState({
                  shapeId: shape.id,
                  mode: {
                    kind: 'move',
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: shape,
                  },
                });
              }}
            >
              <svg
                width={shape.width}
                height={shape.height}
                viewBox={`0 0 ${shape.width} ${shape.height}`}
                className="w-full h-full overflow-visible"
              >
                {renderShapeSvg(shape)}
              </svg>

              {/* Selection Handles */}
              {isSelected && (
                <>
                  {/* Top Rotate Handle */}
                  <button
                    type="button"
                    aria-label="Rotate shape"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const parentRect =
                        e.currentTarget.parentElement?.getBoundingClientRect();
                      if (!parentRect) return;
                      setDragState({
                        shapeId: shape.id,
                        mode: {
                          kind: 'rotate',
                          centerX: parentRect.left + parentRect.width / 2,
                          centerY: parentRect.top + parentRect.height / 2,
                          orig: shape,
                        },
                      });
                    }}
                    className="absolute -top-6 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-grab active:cursor-grabbing"
                  />

                  {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      aria-label={`Resize ${corner}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          shapeId: shape.id,
                          mode: {
                            kind: 'resize',
                            corner,
                            startX: e.clientX,
                            startY: e.clientY,
                            orig: shape,
                          },
                        });
                      }}
                      className={`absolute w-3.5 h-3.5 rounded-xs bg-white border-2 border-blue-600 shadow ${
                        corner === 'nw'
                          ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                          : corner === 'ne'
                            ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                            : corner === 'sw'
                              ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                              : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                      }`}
                    />
                  ))}
                </>
              )}
            </div>

            {/* Floating Shape Inspector & Mobile Nudge Bar */}
            {isSelected && (
              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute left-0 top-full mt-2 z-30 flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-900 text-white shadow-xl border border-slate-700 min-w-max"
              >
                {/* Color Swatches */}
                <div className="flex items-center gap-1 pr-1.5 border-r border-slate-700">
                  {SHAPE_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => mutateShape(shape.id, { color: c.value })}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        shape.color === c.value
                          ? 'ring-2 ring-white border-transparent scale-110'
                          : 'border-white/40'
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>

                {/* Stroke Width */}
                <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-700">
                  {[1, 2, 3, 4].map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => mutateShape(shape.id, { strokeWidth: sw })}
                      className={`h-6 px-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                        shape.strokeWidth === sw
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {sw}px
                    </button>
                  ))}
                </div>

                {/* Rotate & Mobile Nudge Controls */}
                <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-700">
                  <button
                    type="button"
                    title="Rotate -15°"
                    onClick={() =>
                      mutateShape(shape.id, { rotation: shape.rotation - 15 })
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Rotate +15°"
                    onClick={() =>
                      mutateShape(shape.id, { rotation: shape.rotation + 15 })
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Move Left"
                    onClick={() =>
                      mutateShape(shape.id, { x: Math.max(0, shape.x - 6) })
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Move Up"
                    onClick={() =>
                      mutateShape(shape.id, { y: Math.max(0, shape.y - 6) })
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Move Down"
                    onClick={() => mutateShape(shape.id, { y: shape.y + 6 })}
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Move Right"
                    onClick={() => mutateShape(shape.id, { x: shape.x + 6 })}
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                {/* Duplicate & Delete */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Duplicate shape"
                    onClick={() => duplicateShape(shape)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-800 text-slate-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete shape"
                    onClick={() => deleteShape(shape.id)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-red-600 text-red-400 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
