<script lang="ts">
  import { DialStore } from 'dialkit/store';
  import type { PanelConfig } from 'dialkit/store';
  import { themeCSS } from '../theme-css';
  import Portal from '../Portal.svelte';
  import Panel from './Panel.svelte';

  export type DialPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  export type DialMode = 'popover' | 'inline';

  let { position = 'top-right', defaultOpen = true, mode = 'popover' } = $props<{
    position?: DialPosition;
    defaultOpen?: boolean;
    mode?: DialMode;
  }>();

  const inline = $derived(mode === 'inline');

  let panels = $state<PanelConfig[]>([]);
  let mounted = $state(false);

  // Drag state for popover mode
  const DRAG_THRESHOLD = 3;
  let dragPos = $state<{ x: number; y: number } | null>(null);
  let isDragging = $state(false);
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

  const panelStyle = $derived(
    dragPos && !inline
      ? `left:${dragPos.x}px;top:${dragPos.y}px;right:auto;bottom:auto;`
      : undefined
  );

  $effect(() => {
    if (typeof document === 'undefined') return;
    const id = 'dialkit-theme';
    if (!document.getElementById(id)) {
      const style = document.createElement('style');
      style.id = id;
      style.textContent = themeCSS;
      document.head.appendChild(style);
    }
  });

  $effect(() => {
    if (typeof window === 'undefined') return;

    mounted = true;
    panels = DialStore.getPanels();

    const unsub = DialStore.subscribeGlobal(() => {
      panels = DialStore.getPanels();
    });

    return unsub;
  });

  function handlePointerDown(e: PointerEvent) {
    if (inline) return;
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
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragState) return;

    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;

    if (!dragState.dragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      dragState.dragging = true;
      isDragging = true;
    }

    const x = Math.max(0, Math.min(window.innerWidth - 42, dragState.startLeft + dx));
    const y = Math.max(0, Math.min(window.innerHeight - 42, dragState.startTop + dy));

    dragPos = { x, y };
  }

  function handlePointerUp() {
    if (!dragState) return;

    if (panelRef) panelRef.releasePointerCapture(dragState.pointerId);

    justDragged = dragState.dragging;
    dragState = null;
    isDragging = false;
  }

  function handleClickCapture(e: MouseEvent) {
    if (justDragged) {
      e.stopPropagation();
      justDragged = false;
    }
  }

  // Add capture-phase click listener to prevent toggle after drag
  $effect(() => {
    if (inline || !panelRef) return;
    panelRef.addEventListener('click', handleClickCapture, true);
    return () => panelRef?.removeEventListener('click', handleClickCapture, true);
  });
</script>

{#if mounted && panels.length > 0}
  {#snippet content()}
    <div class="dialkit-root" data-mode={mode}>
      <div
        bind:this={panelRef}
        class="dialkit-panel"
        data-mode={mode}
        data-position={inline || dragPos ? undefined : position}
        data-dragging={isDragging ? 'true' : undefined}
        style={panelStyle}
        onpointerdown={!inline ? handlePointerDown : undefined}
        onpointermove={!inline ? handlePointerMove : undefined}
        onpointerup={!inline ? handlePointerUp : undefined}
        onpointercancel={!inline ? handlePointerUp : undefined}
      >
        {#each panels as panel (panel.id)}
          <Panel {panel} defaultOpen={inline || defaultOpen} {inline} />
        {/each}
      </div>
    </div>
  {/snippet}

  {#if inline}
    {@render content()}
  {:else}
    <Portal target="body">
      {@render content()}
    </Portal>
  {/if}
{/if}
