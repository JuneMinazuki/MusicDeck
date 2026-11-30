import { onBeforeUnmount, ref, type Ref } from "vue";

export function useQueueDragReorder(
  listRef: Ref<HTMLElement | null>,
  onReorder: (fromIndex: number, toIndex: number) => void
) {
  const draggingId = ref<string | null>(null);
  const didDrag = ref(false);

  let activeCleanup: (() => void) | null = null;
  let rafId: number | null = null;

  function cleanupDragListeners() {
    activeCleanup?.();
    activeCleanup = null;
  }

  function onRowPointerDown(event: PointerEvent, startIndex: number) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement | null)?.closest("button")) return;

    const container = listRef.value;
    if (!container) return;

    const rows = Array.from(
      container.querySelectorAll<HTMLElement>("[data-queue-track-id]")
    );
    const draggedId = rows[startIndex]?.dataset.queueTrackId;
    if (!draggedId) return;

    // Clean up any stale drag state before starting a new drag
    cleanupDragListeners();

    const startY = event.clientY;
    let moved = false;
    let lastSwapY: number | null = null;

    function onPointerMove(moveEvent: PointerEvent) {
      if (!moved && Math.abs(moveEvent.clientY - startY) < 4) return;

      if (!moved) {
        moved = true;
        didDrag.value = true;
        draggingId.value = draggedId ?? null;
      }

      if (!listRef.value || !draggingId.value) return;
      if (lastSwapY !== null && Math.abs(moveEvent.clientY - lastSwapY) < 6) {
        return;
      }

      const currentRows = Array.from(
        listRef.value.querySelectorAll<HTMLElement>("[data-queue-track-id]")
      );
      const currentIndex = currentRows.findIndex(
        (el) => el.dataset.queueTrackId === draggingId.value
      );
      if (currentIndex === -1) return;

      let nextIndex = currentRows.length - 1;
      for (let i = 0; i < currentRows.length; i++) {
        const rect = currentRows[i].getBoundingClientRect();
        if (moveEvent.clientY < rect.top + rect.height / 2) {
          nextIndex = i;
          break;
        }
      }

      if (nextIndex !== currentIndex) {
        onReorder(currentIndex, nextIndex);
        lastSwapY = moveEvent.clientY;
      }
    }

    function teardown(resetDidDrag: boolean) {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      if (activeCleanup === stop) {
        activeCleanup = null;
      }

      draggingId.value = null;
      lastSwapY = null;

      if (resetDidDrag && moved) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          didDrag.value = false;
        });
      }
    }

    function stop() {
      teardown(false);
    }

    function onPointerUp() {
      teardown(true);
    }

    activeCleanup = stop;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  onBeforeUnmount(() => {
    cleanupDragListeners();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  return {
    draggingId,
    didDrag,
    onRowPointerDown,
    cleanupDragListeners,
  };
}
