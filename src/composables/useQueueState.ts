import { computed, ref, watch, type Ref } from "vue";
import type { Track, RepeatMode } from "../types";
import { useQueueSettings } from "./useQueueSettings";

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
  const { settings: queueSettings } = useQueueSettings();

  const customQueueIds = ref<string[] | null>(null);
  const knownTrackIds = ref<Set<string>>(new Set(tracks.value.map((t) => t.id)));

  const isQueueCustomized = computed(() => customQueueIds.value !== null);

  const playNextIds = ref<string[]>([]);

  const playNextTracks = computed<Track[]>(() =>
    mapTrackIds(tracks.value, playNextIds.value)
  );

  watch(tracks, () => {
    const validIds = new Set(tracks.value.map((t) => t.id));
    playNextIds.value = playNextIds.value.filter((id) => validIds.has(id));
  });

  function enqueuePlayNext(trackId: string) {
    if (!tracks.value.some((t) => t.id === trackId)) return;
    playNextIds.value = [...playNextIds.value, trackId];
  }

  function consumePlayNextTrack(trackId: string) {
    const idx = playNextIds.value.indexOf(trackId);
    if (idx !== -1) {
      const next = [...playNextIds.value];
      next.splice(idx, 1);
      playNextIds.value = next;
    }
  }

  function removePlayNext(trackId: string) {
    playNextIds.value = playNextIds.value.filter((id) => id !== trackId);
  }

  const queueTrackIds = computed<string[]>(() =>
    customQueueIds.value ?? defaultOrderedTracks.value.map((t) => t.id)
  );

  const queueTracks = computed<Track[]>(() =>
    mapTrackIds(tracks.value, queueTrackIds.value)
  );

  const nextTrack = computed<Track | null>(() => {
    if (playNextTracks.value.length > 0) {
      return playNextTracks.value[0];
    }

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
      const validIds = new Set(tracks.value.map((t) => t.id));
      const newlyImportedIds = defaultOrderedTracks.value
        .map((t) => t.id)
        .filter((id) => !knownTrackIds.value.has(id));

      knownTrackIds.value = validIds;

      const shouldAutoAdd = queueSettings.value.autoAddImportedToQueue;

      if (customQueueIds.value === null) {
        // If auto-add is OFF and new songs were imported, freeze the existing queue
        // without the newly imported tracks so they stay out of the Queue tab.
        if (!shouldAutoAdd && newlyImportedIds.length > 0) {
          const newlyImportedSet = new Set(newlyImportedIds);
          customQueueIds.value = defaultOrderedTracks.value
            .map((t) => t.id)
            .filter((id) => !newlyImportedSet.has(id));
        }
        return;
      }

      const kept = customQueueIds.value.filter((id) => validIds.has(id));

      if (shouldAutoAdd && newlyImportedIds.length > 0) {
        const keptSet = new Set(kept);
        const toAppend = newlyImportedIds.filter((id) => !keptSet.has(id));
        customQueueIds.value = [...kept, ...toAppend];
      } else {
        customQueueIds.value = kept;
      }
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

  function ensureTrackInQueue(trackId: string) {
    if (!tracks.value.some((t) => t.id === trackId)) return;
    if (customQueueIds.value === null) return;
    if (!customQueueIds.value.includes(trackId)) {
      customQueueIds.value = [...customQueueIds.value, trackId];
    }
  }

  return {
    customQueueIds,
    isQueueCustomized,
    queueTrackIds,
    queueTracks,
    nextTrack,
    playNextTracks,
    removeFromQueue,
    resetQueueToList,
    reorderQueue,
    applyRandomQueue,
    enqueuePlayNext,
    removePlayNext,
    consumePlayNextTrack,
    ensureTrackInQueue,
  };
}
