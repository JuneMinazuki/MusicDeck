import { computed, nextTick, ref, watch, type Ref } from "vue";
import type { Track } from "../types";

export function useAudioPlayer(
  tracks: Ref<Track[]>,
  audioRef: Ref<HTMLAudioElement | null>
) {
  const currentTrackId = ref<string | null>(null);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.8);

  const currentIndex = computed(() =>
    tracks.value.findIndex((t) => t.id === currentTrackId.value)
  );

  const currentTrack = computed(() =>
    currentIndex.value >= 0 ? tracks.value[currentIndex.value] : null
  );

  const hasPrev = computed(() => currentIndex.value > 0);
  const hasNext = computed(
    () => currentIndex.value >= 0 && currentIndex.value < tracks.value.length - 1
  );

  const nextTrack = computed(() =>
    hasNext.value ? tracks.value[currentIndex.value + 1] : null
  );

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
    currentTrackId.value = id;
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
    currentTrackId.value = tracks.value[currentIndex.value - 1].id;
    currentTime.value = 0;
    playCurrentTrack();
  }

  function playNext() {
    if (!hasNext.value) return;
    currentTrackId.value = tracks.value[currentIndex.value + 1].id;
    currentTime.value = 0;
    playCurrentTrack();
  }

  function handleTrackRemoved(removedId: string, removedIndex: number) {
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
    if (hasNext.value) {
      playNext();
    } else {
      isPlaying.value = false;
    }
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
