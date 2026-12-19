import React, { useCallback, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

interface FloatingAdviceAIButtonProps {
  onOpen: () => void;
  onDismiss: () => void;
}

const DRAG_ACTIVATE_PX = 8;
const DISMISS_DISTANCE_Y = 72;

export function FloatingAdviceAIButton({ onOpen, onDismiss }: FloatingAdviceAIButtonProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isOverDismiss, setIsOverDismiss] = useState(false);

  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const movedRef = useRef(false);
  const dismissZoneRef = useRef<HTMLDivElement | null>(null);

  const checkInDismissZone = useCallback((clientX: number, clientY: number, dy: number) => {
    if (dy >= DISMISS_DISTANCE_Y) return true;
    const zone = dismissZoneRef.current;
    if (!zone) return false;
    const rect = zone.getBoundingClientRect();
    const pad = 28;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    startPointRef.current = { x: e.clientX, y: e.clientY };
    movedRef.current = false;
    setIsOverDismiss(false);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!startPointRef.current) return;
    const dx = e.clientX - startPointRef.current.x;
    const dy = e.clientY - startPointRef.current.y;

    if (!movedRef.current && Math.hypot(dx, dy) >= DRAG_ACTIVATE_PX) {
      movedRef.current = true;
      setIsDragging(true);
    }

    if (movedRef.current) {
      // Allow smooth horizontal drift and downward pull; limit upward drag slightly
      const clampedX = Math.max(-220, Math.min(24, dx));
      const clampedY = Math.max(-120, Math.min(140, dy));
      setOffset({ x: clampedX, y: clampedY });
      setIsOverDismiss(checkInDismissZone(e.clientX, e.clientY, dy));
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (!startPointRef.current) return;
    const dy = e.clientY - startPointRef.current.y;
    const shouldDismiss = !cancelled && movedRef.current && checkInDismissZone(e.clientX, e.clientY, dy);
    const wasTap = !cancelled && !movedRef.current;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    startPointRef.current = null;
    setIsDragging(false);
    setIsOverDismiss(false);
    setOffset({ x: 0, y: 0 });

    if (shouldDismiss) {
      onDismiss();
    } else if (wasTap) {
      onOpen();
    }
  };

  return (
    <>
      {/* Subtle circular dismiss target shown only while dragging */}
      {isDragging && (
        <div
          ref={dismissZoneRef}
          aria-hidden="true"
          className={`fixed left-1/2 -translate-x-1/2 bottom-[5.25rem] md:bottom-8 z-40 w-13 h-13 rounded-full flex items-center justify-center border-2 transition-all duration-150 pointer-events-none ${
            isOverDismiss
              ? 'bg-rose-500/95 border-rose-200 text-white scale-115 shadow-lg shadow-rose-500/40'
              : 'bg-[var(--acc-card)]/90 border-[var(--acc-border)] text-[var(--acc-muted)] shadow-xl backdrop-blur-md'
          }`}
        >
          <X className="w-6 h-6" />
        </div>
      )}

      {/* Floating Advice AI pill with colorful rotating border light strip */}
      <div
        className="fixed right-3.5 sm:right-5 bottom-[4.75rem] md:bottom-6 z-40 select-none"
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) ${isOverDismiss ? 'scale(0.88)' : 'scale(1)'}`,
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpen();
            }
          }}
          aria-label="Advice AI खोलें (हटाने के लिए नीचे खींचें)"
          title="Advice AI — हटाने के लिए नीचे खींचें"
          style={{ touchAction: 'none' }}
          className="acc-assistant-beam-colorful p-[2px] rounded-full shadow-[0_8px_28px_rgba(56,189,248,0.28)] hover:shadow-[0_10px_32px_rgba(168,85,247,0.38)] active:scale-95 transition-shadow cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[var(--acc-bg)]/95 backdrop-blur-md text-[var(--acc-text)]">
            <span className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-400/25 via-indigo-500/30 to-pink-500/25 border border-sky-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
            </span>
            <span className="font-display text-xs sm:text-[13px] font-bold tracking-tight whitespace-nowrap bg-gradient-to-r from-cyan-200 via-sky-200 to-purple-200 bg-clip-text text-transparent">
              Advice AI
            </span>
          </span>
        </button>
      </div>
    </>
  );
}
