import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { RepeatMode, Track } from "../types";
import { usePlaybackSettings } from "./usePlaybackSettings";
import { analyzeTrackAudio, getCachedTrackAnalysis } from "../utils/audioAnalysis";

interface OutgoingCrossfadeDeck {
  audio: HTMLAudioElement;
  fadeInterval: number | null;
  cleanupTimer: number | null;
  disposed: boolean;
}

export function useAudioPlayer(
  tracks: Ref<Track[]>,
  audioRef: Ref<HTMLAudioElement | null>,
  options?: {
    getNextTrack?: () => Track | null;
    consumePlayNextTrack?: (trackId: string) => void;
  }
) {
  const { settings } = usePlaybackSettings();

  const currentTrackId = ref<string | null>(null);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.8);
  const isRandom = ref(false);
  const repeatMode = ref<RepeatMode>("off");
  const historyIds = ref<string[]>([]);

  // Crossfade & seek state
  const outgoingDecks = new Set<OutgoingCrossfadeDeck>();
  let crossfadeTriggeredForTrackId: string | null = null;
  let isSeekingMedia = false;
  let pendingSeekTarget: number | null = null;
  let hasManualSeeked = false;
  let analysisTimerId: number | null = null;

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

  function clearScheduledAnalysis() {
    if (analysisTimerId !== null) {
      window.clearTimeout(analysisTimerId);
      analysisTimerId = null;
    }
  }

  function applyGain() {
    if (audioRef.value) {
      audioRef.value.volume = Math.max(0, Math.min(1, volume.value));
    }
  }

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
    if (isRandom.value) return null;
    if (currentIndex.value < tracks.value.length - 1) {
      return tracks.value[currentIndex.value + 1];
    }
    if (repeatMode.value === "all") {
      return tracks.value[0];
    }
    return null;
  });

  const LEADING_SILENCE_PADDING_S = 0.2;
  const TRAILING_SILENCE_PADDING_S = 0.2;

  function applyLeadingSilenceIfNeeded(
    audio: HTMLAudioElement,
    trackId: string,
    leadingSilenceEnd: number,
    knownDuration: number
  ) {
    if (!settings.value.skipEmptySections) return;
    if (hasManualSeeked || isSeekingMedia) return;
    if (currentTrackId.value !== trackId) return;

    const paddedStart = leadingSilenceEnd - LEADING_SILENCE_PADDING_S;
    if (paddedStart <= 0.1) return;

    const maxAllowed = knownDuration > 0.3 ? knownDuration - 0.25 : paddedStart;
    const target = Math.min(paddedStart, Math.max(0, maxAllowed));

    if (audio.currentTime < target - 0.05) {
      try {
        audio.currentTime = target;
        currentTime.value = target;
      } catch {
        // Ignore seek errors before media is ready
      }
    }
  }

  function scheduleTrackAnalysis(track: Track, delayMs = 250) {
    clearScheduledAnalysis();
    if (!settings.value.skipEmptySections) {
      return;
    }

    const targetTrackId = track.id;
    const targetUrl = track.url;

    analysisTimerId = window.setTimeout(async () => {
      analysisTimerId = null;
      if (currentTrackId.value !== targetTrackId) return;

      const analysis = await analyzeTrackAudio(targetTrackId, targetUrl);
      if (!analysis || currentTrackId.value !== targetTrackId) return;

      if (
        settings.value.skipEmptySections &&
        audioRef.value &&
        !hasManualSeeked &&
        !isSeekingMedia
      ) {
        const effectiveDuration =
          duration.value > 0 ? duration.value : analysis.duration;
        applyLeadingSilenceIfNeeded(
          audioRef.value,
          targetTrackId,
          analysis.leadingSilenceEnd,
          effectiveDuration
        );
      }
    }, delayMs);
  }

  async function prepareCurrentTrack(startAtLeadingSilence = false) {
    await nextTick();
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return null;

    clearScheduledAnalysis();
    hasManualSeeked = false;
    isSeekingMedia = false;
    pendingSeekTarget = null;
    crossfadeTriggeredForTrackId = null;

    const track = currentTrack.value;

    if (startAtLeadingSilence && settings.value.skipEmptySections) {
      const cached = getCachedTrackAnalysis(track.id);
      if (cached && cached.leadingSilenceEnd > 0.1) {
        const effDur = duration.value > 0 ? duration.value : cached.duration;
        applyLeadingSilenceIfNeeded(audio, track.id, cached.leadingSilenceEnd, effDur);
      }
    }

    applyGain();
    return { audio, track };
  }

  async function playCurrentTrack(_fadeInDuration = 0, startAtLeadingSilence = false) {
    const prepared = await prepareCurrentTrack(startAtLeadingSilence);
    if (!prepared) return;

    const { audio, track } = prepared;
    try {
      await audio.play();
      isPlaying.value = true;
      scheduleTrackAnalysis(track, 250);
    } catch {
      isPlaying.value = false;
    }
  }

  async function startOrPrepareSwitchedTrack(fadeInDuration = 0) {
    if (settings.value.dontAutoStart) {
      audioRef.value?.pause();
      isPlaying.value = false;
      await prepareCurrentTrack(true);
      return;
    }
    await playCurrentTrack(fadeInDuration, true);
  }

  function disposeOutgoingDeck(deck: OutgoingCrossfadeDeck) {
    if (deck.disposed) return;
    deck.disposed = true;
    if (deck.fadeInterval !== null) {
      window.clearInterval(deck.fadeInterval);
      deck.fadeInterval = null;
    }
    if (deck.cleanupTimer !== null) {
      window.clearTimeout(deck.cleanupTimer);
      deck.cleanupTimer = null;
    }
    try {
      deck.audio.pause();
      deck.audio.removeAttribute("src");
      deck.audio.load();
    } catch {
      // Ignore cleanup errors
    }
    outgoingDecks.delete(deck);
  }

  function stopOutgoingCrossfades() {
    for (const deck of Array.from(outgoingDecks)) {
      disposeOutgoingDeck(deck);
    }
  }

  function triggerCrossfadeToNext() {
    const outgoingTrack = currentTrack.value;
    const audio = audioRef.value;
    if (!outgoingTrack || !audio) {
      playNext(true);
      return;
    }

    const fadeSec = Math.max(1, Math.min(12, settings.value.crossfadeDuration));
    const outgoingTime = audio.currentTime;
    const startVol = Math.max(0, Math.min(1, volume.value));

    const outAudio = new Audio();
    outAudio.preload = "auto";
    outAudio.volume = startVol;

    const deck: OutgoingCrossfadeDeck = {
      audio: outAudio,
      fadeInterval: null,
      cleanupTimer: null,
      disposed: false,
    };
    outgoingDecks.add(deck);

    const startFadeOut = () => {
      if (deck.disposed) return;
      try {
        if (outgoingTime > 0 && Number.isFinite(outgoingTime)) {
          outAudio.currentTime = outgoingTime;
        }
      } catch {
        // Ignore seek timing issues if near end
      }

      const startMs = performance.now();
      const durationMs = fadeSec * 1000;

      outAudio.play().catch(() => disposeOutgoingDeck(deck));

      deck.fadeInterval = window.setInterval(() => {
        if (deck.disposed) return;
        const elapsed = performance.now() - startMs;
        const progress = Math.min(1, elapsed / durationMs);
        outAudio.volume = Math.max(0, startVol * (1 - progress));
        if (progress >= 1) {
          if (deck.fadeInterval !== null) {
            window.clearInterval(deck.fadeInterval);
            deck.fadeInterval = null;
          }
          disposeOutgoingDeck(deck);
        }
      }, 50);

      deck.cleanupTimer = window.setTimeout(() => {
        disposeOutgoingDeck(deck);
      }, durationMs + 300);
    };

    outAudio.src = outgoingTrack.url;
    if (outAudio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      startFadeOut();
    } else {
      const onReady = () => {
        outAudio.removeEventListener("canplay", onReady);
        outAudio.removeEventListener("error", onError);
        startFadeOut();
      };
      const onError = () => {
        outAudio.removeEventListener("canplay", onReady);
        outAudio.removeEventListener("error", onError);
        disposeOutgoingDeck(deck);
      };
      outAudio.addEventListener("canplay", onReady, { once: true });
      outAudio.addEventListener("error", onError, { once: true });
    }

    // Advance primary deck and fade in
    playNext(true, fadeSec);
  }

  function selectTrack(id: string) {
    stopOutgoingCrossfades();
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
    startOrPrepareSwitchedTrack(0);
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
    stopOutgoingCrossfades();
    if (!hasPrev.value) return;

    if (isRandom.value && historyIds.value.length > 0) {
      const prevId = historyIds.value.pop();
      if (prevId) {
        currentTrackId.value = prevId;
        currentTime.value = 0;
        startOrPrepareSwitchedTrack(0);
        return;
      }
    }

    if (currentIndex.value > 0) {
      currentTrackId.value = tracks.value[currentIndex.value - 1].id;
    } else if (repeatMode.value === "all" && tracks.value.length > 0) {
      currentTrackId.value = tracks.value[tracks.value.length - 1].id;
    }
    currentTime.value = 0;
    startOrPrepareSwitchedTrack(0);
  }

  function playNext(fromEnded = false, fadeInDuration = 0) {
    if (fadeInDuration === 0) {
      stopOutgoingCrossfades();
    }

    if (fromEnded && repeatMode.value === "one" && currentTrack.value) {
      currentTime.value = 0;
      if (audioRef.value) audioRef.value.currentTime = 0;
      playCurrentTrack(fadeInDuration, true);
      return;
    }

    if (fromEnded && !settings.value.autoPlayNext) {
      stopOutgoingCrossfades();
      isPlaying.value = false;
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
      if (fromEnded) {
        playCurrentTrack(fadeInDuration, true);
      } else {
        startOrPrepareSwitchedTrack(fadeInDuration);
      }
      return;
    }

    if (!hasNext.value) {
      if (fromEnded) {
        stopOutgoingCrossfades();
        isPlaying.value = false;
      }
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
    if (fromEnded) {
      playCurrentTrack(fadeInDuration, true);
    } else {
      startOrPrepareSwitchedTrack(fadeInDuration);
    }
  }

  function handleTrackRemoved(removedId: string, removedIndex: number) {
    historyIds.value = historyIds.value.filter((id) => id !== removedId);
    if (currentTrackId.value !== removedId) return;

    clearScheduledAnalysis();
    stopOutgoingCrossfades();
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
        playCurrentTrack(0, true);
      }
    }
  }

  function seek(time: number) {
    const audio = audioRef.value;
    if (!audio) return;

    const maxDur =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : duration.value > 0
          ? duration.value
          : Infinity;

    const target = Number.isFinite(time)
      ? Math.max(0, Math.min(time, maxDur))
      : 0;

    if (target < audio.currentTime) {
      crossfadeTriggeredForTrackId = null;
    }

    hasManualSeeked = true;
    pendingSeekTarget = target;
    currentTime.value = target;

    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      if (Math.abs(audio.currentTime - target) > 0.01) {
        isSeekingMedia = true;
        audio.currentTime = target;
      } else {
        isSeekingMedia = false;
        pendingSeekTarget = null;
      }
    } else {
      isSeekingMedia = true;
    }
  }

  function onSeeked() {
    const audio = audioRef.value;
    isSeekingMedia = false;
    pendingSeekTarget = null;
    if (!audio) return;
    currentTime.value = audio.currentTime;
  }

  function onTimeUpdate() {
    const audio = audioRef.value;
    if (!audio) return;

    if (audio.seeking) {
      return;
    }

    if (isSeekingMedia) {
      isSeekingMedia = false;
      pendingSeekTarget = null;
    }

    currentTime.value = audio.currentTime;

    const track = currentTrack.value;
    if (!track || !isPlaying.value) return;

    const analysis = settings.value.skipEmptySections
      ? getCachedTrackAnalysis(track.id)
      : null;

    const trackDuration =
      duration.value > 0 ? duration.value : (analysis?.duration ?? 0);

    const paddedTrailingEnd =
      analysis && analysis.trailingSilenceStart > 0
        ? Math.min(trackDuration, analysis.trailingSilenceStart + TRAILING_SILENCE_PADDING_S)
        : trackDuration;

    const effectiveEnd =
      settings.value.skipEmptySections &&
      analysis &&
      analysis.trailingSilenceStart > 0 &&
      paddedTrailingEnd < trackDuration - 0.1
        ? paddedTrailingEnd
        : trackDuration;

    const canCrossfade =
      settings.value.crossfadeEnabled &&
      settings.value.autoPlayNext &&
      crossfadeTriggeredForTrackId !== track.id &&
      repeatMode.value !== "one" &&
      (hasNext.value || Boolean(options?.getNextTrack?.()));

    if (
      canCrossfade &&
      effectiveEnd > settings.value.crossfadeDuration + 0.5 &&
      audio.currentTime >= effectiveEnd - settings.value.crossfadeDuration
    ) {
      crossfadeTriggeredForTrackId = track.id;
      triggerCrossfadeToNext();
      return;
    }

    // Trailing silence skip
    if (
      settings.value.skipEmptySections &&
      analysis &&
      paddedTrailingEnd < trackDuration - 0.1 &&
      audio.currentTime >= paddedTrailingEnd
    ) {
      playNext(true);
    }
  }

  function onLoadedMetadata() {
    const audio = audioRef.value;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) {
      duration.value = audio.duration;
    }

    if (pendingSeekTarget !== null) {
      audio.currentTime = pendingSeekTarget;
      return;
    }

    if (settings.value.skipEmptySections && currentTrack.value) {
      const cached = getCachedTrackAnalysis(currentTrack.value.id);
      if (cached && cached.leadingSilenceEnd > 0.1) {
        applyLeadingSilenceIfNeeded(
          audio,
          currentTrack.value.id,
          cached.leadingSilenceEnd,
          duration.value || cached.duration
        );
      }
    }
  }

  function onEnded() {
    playNext(true);
  }

  watch(volume, () => {
    applyGain();
  });

  watch(
    () => settings.value.skipEmptySections,
    (enabled) => {
      if (enabled && currentTrack.value) {
        scheduleTrackAnalysis(currentTrack.value, 50);
      } else {
        clearScheduledAnalysis();
      }
    }
  );

  onBeforeUnmount(() => {
    clearScheduledAnalysis();
    stopOutgoingCrossfades();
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
    onSeeked,
    onTimeUpdate,
    onLoadedMetadata,
    onEnded,
  };
}
