import { computed, ref, watch, type Ref } from "vue";
import type { Track, RepeatMode } from "../types";

export function mapTrackIds(tracks: Track[], ids: string[]): Track[] {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return ids.map((id) => byId.get(id)).filter((t): t is Track => Boolean(t));
}

export function useQueueState(
  tracks: Ref<Track[]>,
  defaultOrderedTracks: Ref<Track[]>,
  currentTrackId: Ref<string | null>,
  fallbackNextTrack: Ref<Track | null>,
  repeatMode: Ref<RepeatMode>
) {
  const customQueueIds = ref<string[] | null>(null);

  const isQueueCustomized = computed(() => customQueueIds.value !== null);

  const queueTrackIds = computed<string[]>(() =>
    customQueueIds.value ?? defaultOrderedTracks.value.map((t) => t.id)
  );

  const queueTracks = computed<Track[]>(() =>
    mapTrackIds(tracks.value, queueTrackIds.value)
  );

  const nextTrack = computed<Track | null>(() => {
    const queue = queueTracks.value;
    if (queue.length === 0) return null;

    if (!currentTrackId.value) {
      return queue[0] ?? fallbackNextTrack.value;
    }

    const currentIdx = queue.findIndex((t) => t.id === currentTrackId.value);
    if (currentIdx === -1) {
      return queue[0] ?? fallbackNextTrack.value;
    }

    if (currentIdx + 1 < queue.length) {
      return queue[currentIdx + 1];
    }

    return repeatMode.value === "all" ? queue[0] : null;
  });

  watch(
    [tracks, defaultOrderedTracks],
    () => {
      if (!customQueueIds.value) return;

      const validIds = new Set(tracks.value.map((t) => t.id));
      const kept = customQueueIds.value.filter((id) => validIds.has(id));
      const keptSet = new Set(kept);
      const added = defaultOrderedTracks.value
        .map((t) => t.id)
        .filter((id) => !keptSet.has(id));

      customQueueIds.value = [...kept, ...added];
    },
    { immediate: true }
  );

  function customizeQueueIfNeeded() {
    if (customQueueIds.value === null) {
      customQueueIds.value = defaultOrderedTracks.value.map((t) => t.id);
    }
  }

  function removeFromQueue(id: string) {
    customizeQueueIfNeeded();
    if (!customQueueIds.value) return;
    customQueueIds.value = customQueueIds.value.filter((trackId) => trackId !== id);
  }

  function resetQueueToList() {
    customQueueIds.value = null;
  }

  function reorderQueue(fromIndex: number, toIndex: number) {
    customizeQueueIfNeeded();
    const ids = customQueueIds.value;
    if (!ids) return;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= ids.length ||
      toIndex >= ids.length
    ) {
      return;
    }
    const updated = [...ids];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    customQueueIds.value = updated;
  }

  function shuffleIds(ids: string[]): string[] {
    const copy = [...ids];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function applyRandomQueue(enabled: boolean, activeTrackId: string | null) {
    if (!enabled) {
      customQueueIds.value = null;
      return;
    }

    const baseIds = (customQueueIds.value ?? defaultOrderedTracks.value.map((t) => t.id)).filter(
      (id) => tracks.value.some((t) => t.id === id)
    );

    if (baseIds.length <= 1) {
      customQueueIds.value = baseIds;
      return;
    }

    if (activeTrackId && baseIds.includes(activeTrackId)) {
      const remaining = shuffleIds(baseIds.filter((id) => id !== activeTrackId));
      const currentIdx = baseIds.indexOf(activeTrackId);
      // Keep current track where it is and shuffle the rest around it
      const merged = [...remaining];
      merged.splice(Math.min(currentIdx, merged.length), 0, activeTrackId);
      customQueueIds.value = merged;
    } else {
      customQueueIds.value = shuffleIds(baseIds);
    }
  }

  return {
    customQueueIds,
    isQueueCustomized,
    queueTrackIds,
    queueTracks,
    nextTrack,
    removeFromQueue,
    resetQueueToList,
    reorderQueue,
    applyRandomQueue
  };
}

export function useQueueDragReorder(
  listRef: Ref<HTMLElement | null>,
  onReorder: (fromIndex: number, toIndex: number) => void
) {
  const draggingId = ref<string | null>(null);
  const didDrag = ref(false);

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

    function onPointerUp() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      draggingId.value = null;
      lastSwapY = null;

      if (moved) {
        requestAnimationFrame(() => {
          didDrag.value = false;
        });
      }
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  return {
    draggingId,
    didDrag,
    onRowPointerDown,
  };
}
