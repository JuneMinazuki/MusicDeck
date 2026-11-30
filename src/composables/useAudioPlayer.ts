import { computed, nextTick, ref, watch, type Ref } from "vue";
import type { RepeatMode, Track } from "../types";

export function useAudioPlayer(
  tracks: Ref<Track[]>,
  audioRef: Ref<HTMLAudioElement | null>,
  options?: {
    getNextTrack?: () => Track | null;
    consumePlayNextTrack?: (trackId: string) => void;
  }
){
  const currentTrackId = ref<string | null>(null);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.8);
  const isRandom = ref(false);
  const repeatMode = ref<RepeatMode>("off");
  const historyIds = ref<string[]>([]);

  const currentIndex = computed(() =>
    tracks.value.findIndex((t) => t.id === currentTrackId.value)
  );

  const currentTrack = computed(() =>
    currentIndex.value >= 0 ? tracks.value[currentIndex.value] : null
  );

  const hasPrev = computed(() => {
    if (tracks.value.length === 0) return false;
    if (isRandom.value && historyIds.value.length > 0) return true;
    if (repeatMode.value === "all") return true;
    return currentIndex.value > 0;
  });

  const hasNext = computed(() => {
    if (tracks.value.length === 0 || currentIndex.value < 0) return false;
    if (repeatMode.value === "one" || repeatMode.value === "all") return true;
    if (isRandom.value) return tracks.value.length > 1;
    return currentIndex.value < tracks.value.length - 1;
  });

  function pickRandomTrackId(): string | null {
    const list = tracks.value;
    if (list.length === 0) return null;
    if (list.length === 1) return list[0].id;

    const candidates = list.filter((t) => t.id !== currentTrackId.value);
    const pool = candidates.length > 0 ? candidates : list;
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx].id;
  }

  const nextTrack = computed<Track | null>(() => {
    if (!currentTrack.value || tracks.value.length === 0) return null;
    if (repeatMode.value === "one") return currentTrack.value;
    if (isRandom.value) return null; // Avoid re-rolling on every render
    if (currentIndex.value < tracks.value.length - 1) {
      return tracks.value[currentIndex.value + 1];
    }
    if (repeatMode.value === "all") {
      return tracks.value[0];
    }
    return null;
  });

  async function playCurrentTrack() {
    await nextTick();
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;
    audio.volume = volume.value;
    try {
      await audio.play();
      isPlaying.value = true;
    } catch {
      isPlaying.value = false;
    }
  }

  function selectTrack(id: string) {
    if (currentTrackId.value === id) {
      togglePlay();
      return;
    }
    if (currentTrackId.value) {
      historyIds.value.push(currentTrackId.value);
    }
    currentTrackId.value = id;
    options?.consumePlayNextTrack?.(id);
    currentTime.value = 0;
    playCurrentTrack();
  }

  function togglePlay() {
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;
    if (isPlaying.value) {
      audio.pause();
      isPlaying.value = false;
    } else {
      playCurrentTrack();
    }
  }

  function playPrev() {
    if (!hasPrev.value) return;

    if (isRandom.value && historyIds.value.length > 0) {
      const prevId = historyIds.value.pop();
      if (prevId) {
        currentTrackId.value = prevId;
        currentTime.value = 0;
        playCurrentTrack();
        return;
      }
    }

    if (currentIndex.value > 0) {
      currentTrackId.value = tracks.value[currentIndex.value - 1].id;
    } else if (repeatMode.value === "all" && tracks.value.length > 0) {
      currentTrackId.value = tracks.value[tracks.value.length - 1].id;
    }
    currentTime.value = 0;
    playCurrentTrack();
  }

  function playNext(fromEnded = false) {
    if (fromEnded && repeatMode.value === "one" && currentTrack.value) {
      currentTime.value = 0;
      if (audioRef.value) audioRef.value.currentTime = 0;
      playCurrentTrack();
      return;
    }

    const customNext = options?.getNextTrack?.() ?? null;
    if (customNext) {
      if (currentTrackId.value) {
        historyIds.value.push(currentTrackId.value);
      }
      currentTrackId.value = customNext.id;
      options?.consumePlayNextTrack?.(customNext.id);
      currentTime.value = 0;
      playCurrentTrack();
      return;
    }

    if (!hasNext.value) {
      if (fromEnded) isPlaying.value = false;
      return;
    }

    if (currentTrackId.value) {
      historyIds.value.push(currentTrackId.value);
    }

    if (isRandom.value) {
      const randomId = pickRandomTrackId();
      if (!randomId) return;
      currentTrackId.value = randomId;
    } else if (currentIndex.value < tracks.value.length - 1) {
      currentTrackId.value = tracks.value[currentIndex.value + 1].id;
    } else if (repeatMode.value === "all") {
      currentTrackId.value = tracks.value[0].id;
    }

    currentTime.value = 0;
    playCurrentTrack();
  }

  function handleTrackRemoved(removedId: string, removedIndex: number) {
    historyIds.value = historyIds.value.filter((id) => id !== removedId);
    if (currentTrackId.value !== removedId) return;

    const wasPlaying = isPlaying.value;
    isPlaying.value = false;
    currentTime.value = 0;
    duration.value = 0;

    if (tracks.value.length === 0) {
      currentTrackId.value = null;
    } else {
      const nextIdx = Math.min(removedIndex, tracks.value.length - 1);
      currentTrackId.value = tracks.value[nextIdx].id;
      if (wasPlaying) {
        playCurrentTrack();
      }
    }
  }

  function seek(time: number) {
    const audio = audioRef.value;
    if (!audio) return;
    audio.currentTime = time;
    currentTime.value = time;
  }

  function onTimeUpdate() {
    if (audioRef.value) {
      currentTime.value = audioRef.value.currentTime;
    }
  }

  function onLoadedMetadata() {
    if (audioRef.value && Number.isFinite(audioRef.value.duration)) {
      duration.value = audioRef.value.duration;
    }
  }

  function onEnded() {
    playNext(true);
  }

  watch(volume, (val) => {
    if (audioRef.value) {
      audioRef.value.volume = val;
    }
  });

  return {
    currentTrackId,
    isPlaying,
    currentTime,
    duration,
    volume,
    isRandom,
    repeatMode,
    audioRef,
    currentTrack,
    hasPrev,
    hasNext,
    nextTrack,
    selectTrack,
    togglePlay,
    playPrev,
    playNext,
    handleTrackRemoved,
    seek,
    onTimeUpdate,
    onLoadedMetadata,
    onEnded,
  };
}
