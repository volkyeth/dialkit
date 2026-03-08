import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { DialStore, PanelConfig } from '../store/DialStore';
import { Panel } from './Panel';

export type DialPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
export type DialMode = 'popover' | 'inline';

interface DialRootProps {
  position?: DialPosition;
  defaultOpen?: boolean;
  mode?: DialMode;
}

const DRAG_THRESHOLD = 3;

export function DialRoot({ position = 'top-right', defaultOpen = true, mode = 'popover' }: DialRootProps) {
  const [panels, setPanels] = useState<PanelConfig[]>([]);
  const [mounted, setMounted] = useState(false);
  const inline = mode === 'inline';

  // Drag state for popover mode
  const panelRef = useRef<HTMLDivElement>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    dragging: boolean;
  } | null>(null);
  const justDraggedRef = useRef(false);

  // Subscribe to global panel changes
  useEffect(() => {
    setMounted(true);
    setPanels(DialStore.getPanels());

    const unsubscribe = DialStore.subscribeGlobal(() => {
      setPanels(DialStore.getPanels());
    });

    return unsubscribe;
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (inline) return;
    const target = e.target as HTMLElement;
    // Only drag from the panel header or collapsed panel
    const header = target.closest('.dialkit-panel-header');
    const collapsed = target.closest('.dialkit-panel-inner[data-collapsed="true"]');
    if (!header && !collapsed) return;
    // Don't drag from toolbar buttons
    if (target.closest('.dialkit-panel-toolbar')) return;

    const panel = panelRef.current;
    if (!panel) return;

    const rect = panel.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      dragging: false,
    };

    panel.setPointerCapture(e.pointerId);
  }, [inline]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const state = dragRef.current;
    if (!state) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.dragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      state.dragging = true;
      setIsDragging(true);
    }

    const x = Math.max(0, Math.min(window.innerWidth - 42, state.startLeft + dx));
    const y = Math.max(0, Math.min(window.innerHeight - 42, state.startTop + dy));

    setDragPos({ x, y });
  }, []);

  const handlePointerUp = useCallback(() => {
    const state = dragRef.current;
    if (!state) return;

    const panel = panelRef.current;
    if (panel) panel.releasePointerCapture(state.pointerId);

    justDraggedRef.current = state.dragging;
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  const handleClickCapture = useCallback((e: React.MouseEvent) => {
    if (justDraggedRef.current) {
      e.stopPropagation();
      justDraggedRef.current = false;
    }
  }, []);

  // Don't render on server
  if (!mounted || typeof window === 'undefined') {
    return null;
  }

  // Don't render if no panels registered
  if (panels.length === 0) {
    return null;
  }

  const panelStyle: React.CSSProperties | undefined =
    dragPos && !inline
      ? { left: dragPos.x, top: dragPos.y, right: 'auto', bottom: 'auto' }
      : undefined;

  const content = (
    <div className="dialkit-root" data-mode={mode}>
      <div
        ref={panelRef}
        className="dialkit-panel"
        data-position={inline || dragPos ? undefined : position}
        data-mode={mode}
        data-dragging={isDragging ? 'true' : undefined}
        style={panelStyle}
        onPointerDown={!inline ? handlePointerDown : undefined}
        onPointerMove={!inline ? handlePointerMove : undefined}
        onPointerUp={!inline ? handlePointerUp : undefined}
        onPointerCancel={!inline ? handlePointerUp : undefined}
        onClickCapture={!inline ? handleClickCapture : undefined}
      >
        {panels.map((panel) => (
          <Panel key={panel.id} panel={panel} defaultOpen={inline || defaultOpen} inline={inline} />
        ))}
      </div>
    </div>
  );

  if (inline) {
    return content;
  }

  return createPortal(content, document.body);
}
