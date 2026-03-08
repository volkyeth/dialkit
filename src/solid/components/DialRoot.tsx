import { createSignal, createEffect, onMount, onCleanup, Show, For } from 'solid-js';
import { Portal } from 'solid-js/web';
import { DialStore } from '../../store/DialStore';
import type { PanelConfig } from '../../store/DialStore';
import { Panel } from './Panel';

export type DialPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
export type DialMode = 'popover' | 'inline';

interface DialRootProps {
  position?: DialPosition;
  defaultOpen?: boolean;
  mode?: DialMode;
}

const DRAG_THRESHOLD = 3;

export function DialRoot(props: DialRootProps) {
  const [panels, setPanels] = createSignal<PanelConfig[]>([]);
  const [mounted, setMounted] = createSignal(false);
  const inline = () => (props.mode ?? 'popover') === 'inline';

  // Drag state for popover mode
  const [dragPos, setDragPos] = createSignal<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = createSignal(false);
  let panelRef: HTMLDivElement | undefined;
  let dragState: {
    pointerId: number;
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    dragging: boolean;
  } | null = null;
  let justDragged = false;

  onMount(() => {
    setMounted(true);
    setPanels(DialStore.getPanels());
    const unsub = DialStore.subscribeGlobal(() => {
      setPanels(DialStore.getPanels());
    });
    onCleanup(unsub);
  });

  // Add capture-phase click listener to prevent toggle after drag
  createEffect(() => {
    if (inline() || !panelRef) return;
    const handler = (e: MouseEvent) => {
      if (justDragged) {
        e.stopPropagation();
        justDragged = false;
      }
    };
    panelRef.addEventListener('click', handler, true);
    onCleanup(() => panelRef?.removeEventListener('click', handler, true));
  });

  const handlePointerDown = (e: PointerEvent) => {
    if (inline()) return;
    const target = e.target as HTMLElement;
    const header = target.closest('.dialkit-panel-header');
    const collapsed = target.closest('.dialkit-panel-inner[data-collapsed="true"]');
    if (!header && !collapsed) return;
    if (target.closest('.dialkit-panel-toolbar')) return;

    if (!panelRef) return;
    const rect = panelRef.getBoundingClientRect();
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      dragging: false,
    };
    panelRef.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragState) return;

    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;

    if (!dragState.dragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      dragState.dragging = true;
      setIsDragging(true);
    }

    const x = Math.max(0, Math.min(window.innerWidth - 42, dragState.startLeft + dx));
    const y = Math.max(0, Math.min(window.innerHeight - 42, dragState.startTop + dy));

    setDragPos({ x, y });
  };

  const handlePointerUp = () => {
    if (!dragState) return;

    if (panelRef) panelRef.releasePointerCapture(dragState.pointerId);

    justDragged = dragState.dragging;
    dragState = null;
    setIsDragging(false);
  };

  const content = () => {
    const pos = dragPos();
    const panelStyle = pos && !inline()
      ? `left:${pos.x}px;top:${pos.y}px;right:auto;bottom:auto;`
      : undefined;

    return (
      <div class="dialkit-root" data-mode={props.mode ?? 'popover'}>
        <div
          ref={panelRef}
          class="dialkit-panel"
          data-position={inline() || pos ? undefined : (props.position ?? 'top-right')}
          data-mode={props.mode ?? 'popover'}
          data-dragging={isDragging() ? 'true' : undefined}
          style={panelStyle}
          onPointerDown={!inline() ? handlePointerDown : undefined}
          onPointerMove={!inline() ? handlePointerMove : undefined}
          onPointerUp={!inline() ? handlePointerUp : undefined}
          onPointerCancel={!inline() ? handlePointerUp : undefined}
        >
          <For each={panels()}>
            {(panel) => <Panel panel={panel} defaultOpen={inline() || (props.defaultOpen ?? true)} inline={inline()} />}
          </For>
        </div>
      </div>
    );
  };

  return (
    <Show when={mounted() && typeof window !== 'undefined' && panels().length > 0}>
      <Show when={!inline()} fallback={content()}>
        <Portal mount={document.body}>
          {content()}
        </Portal>
      </Show>
    </Show>
  );
}
