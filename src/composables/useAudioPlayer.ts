import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { RepeatMode, Track } from "../types";
import { EQ_BANDS, usePlaybackSettings } from "./usePlaybackSettings";
import { analyzeTrackAudio, getCachedTrackAnalysis } from "../utils/audioAnalysis";

interface OutgoingCrossfadeDeck {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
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

  // Web Audio graph state
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaElementAudioSourceNode | null = null;
  let connectedAudioEl: HTMLAudioElement | null = null;
  let eqFilters: BiquadFilterNode[] = [];
  let mainGainNode: GainNode | null = null;

  // Crossfade state
  const outgoingDecks = new Set<OutgoingCrossfadeDeck>();
  let crossfadeTriggeredForTrackId: string | null = null;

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

  function ensureAudioGraph(audio: HTMLAudioElement) {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    if (connectedAudioEl !== audio) {
      try {
        sourceNode = audioCtx.createMediaElementSource(audio);
        connectedAudioEl = audio;

        eqFilters = EQ_BANDS.map((band) => {
          const filter = audioCtx!.createBiquadFilter();
          filter.type = band.type;
          filter.frequency.value = band.frequency;
          filter.Q.value = 1.0;
          filter.gain.value = 0;
          return filter;
        });

        mainGainNode = audioCtx.createGain();
        mainGainNode.gain.value = computeTargetGain();

        let prev: AudioNode = sourceNode;
        for (const filter of eqFilters) {
          prev.connect(filter);
          prev = filter;
        }
        prev.connect(mainGainNode);
        mainGainNode.connect(audioCtx.destination);

        // Let GainNode control volume + normalization
        audio.volume = 1;
        applyEqSettings();
      } catch {
        // Fallback to native HTMLAudioElement volume if Web Audio fails
        audio.volume = volume.value;
      }
    }
  }

  function applyEqSettings() {
    if (!audioCtx || eqFilters.length === 0) return;
    const now = audioCtx.currentTime;
    eqFilters.forEach((filter, idx) => {
      const gain = settings.value.eqEnabled ? (settings.value.eqBands[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(gain, now, 0.02);
    });
  }

  function computeTargetGain(trackId = currentTrackId.value): number {
    let norm = 1;
    if (settings.value.equalizeVolume && trackId) {
      const analysis = getCachedTrackAnalysis(trackId);
      if (analysis) {
        norm = analysis.normalizationGain;
      }
    }
    return Math.max(0, Math.min(2, volume.value * norm));
  }

  function applyGain(rampSeconds = 0.02) {
    if (mainGainNode && audioCtx) {
      const now = audioCtx.currentTime;
      mainGainNode.gain.setTargetAtTime(computeTargetGain(), now, rampSeconds);
    } else if (audioRef.value) {
      audioRef.value.volume = volume.value;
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

  function applyLeadingSilenceIfNeeded(
    audio: HTMLAudioElement,
    trackId: string,
    leadingSilenceEnd: number,
    knownDuration: number
  ) {
    if (!settings.value.skipEmptySections) return;
    if (currentTrackId.value !== trackId) return;
    if (leadingSilenceEnd <= 0.1) return;

    const maxAllowed = knownDuration > 0.3 ? knownDuration - 0.25 : leadingSilenceEnd;
    const target = Math.min(leadingSilenceEnd, Math.max(0, maxAllowed));

    if (audio.currentTime < target - 0.05) {
      try {
        audio.currentTime = target;
        currentTime.value = target;
      } catch {
        // Ignore seek errors before media is ready
      }
    }
  }

  async function runTrackAnalysis(track: Track) {
    if (!settings.value.equalizeVolume && !settings.value.skipEmptySections) {
      return;
    }

    const analysis = await analyzeTrackAudio(track.id, track.url, audioCtx);
    if (!analysis || currentTrackId.value !== track.id) return;

    if (settings.value.equalizeVolume) {
      applyGain();
    }

    if (settings.value.skipEmptySections && audioRef.value) {
      const effectiveDuration =
        duration.value > 0 ? duration.value : analysis.duration;
      applyLeadingSilenceIfNeeded(
        audioRef.value,
        track.id,
        analysis.leadingSilenceEnd,
        effectiveDuration
      );
    }
  }

  async function playCurrentTrack(fadeInDuration = 0, startAtLeadingSilence = false) {
    await nextTick();
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;

    ensureAudioGraph(audio);
    crossfadeTriggeredForTrackId = null;

    const track = currentTrack.value;

    if (startAtLeadingSilence && settings.value.skipEmptySections) {
      const cached = getCachedTrackAnalysis(track.id);
      if (cached && cached.leadingSilenceEnd > 0.1) {
        const effDur = duration.value > 0 ? duration.value : cached.duration;
        applyLeadingSilenceIfNeeded(audio, track.id, cached.leadingSilenceEnd, effDur);
      }
    }

    if (mainGainNode && audioCtx) {
      const now = audioCtx.currentTime;
      const target = computeTargetGain(track.id);
      mainGainNode.gain.cancelScheduledValues(now);
      if (fadeInDuration > 0) {
        mainGainNode.gain.setValueAtTime(0.0001, now);
        mainGainNode.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeInDuration);
      } else {
        mainGainNode.gain.setValueAtTime(target, now);
      }
    } else {
      audio.volume = volume.value;
    }

    runTrackAnalysis(track);

    try {
      await audio.play();
      isPlaying.value = true;
    } catch {
      isPlaying.value = false;
    }
  }

  function disposeOutgoingDeck(deck: OutgoingCrossfadeDeck) {
    if (deck.disposed) return;
    deck.disposed = true;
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
    try {
      deck.source.disconnect();
      deck.gain.disconnect();
    } catch {
      // Ignore disconnect errors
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
    if (!outgoingTrack || !audio || !audioCtx || !mainGainNode) {
      playNext(true);
      return;
    }

    const fadeSec = Math.max(1, Math.min(12, settings.value.crossfadeDuration));
    const outgoingTime = audio.currentTime;
    const outgoingGain = Math.max(0.0001, computeTargetGain(outgoingTrack.id));

    const outAudio = new Audio();
    outAudio.preload = "auto";
    outAudio.volume = 1;

    const outSource = audioCtx.createMediaElementSource(outAudio);
    const outGain = audioCtx.createGain();
    outSource.connect(outGain);
    outGain.connect(audioCtx.destination);

    const deck: OutgoingCrossfadeDeck = {
      audio: outAudio,
      source: outSource,
      gain: outGain,
      cleanupTimer: null,
      disposed: false,
    };
    outgoingDecks.add(deck);

    const startFadeOut = () => {
      if (deck.disposed || !audioCtx) return;
      try {
        if (outgoingTime > 0 && Number.isFinite(outgoingTime)) {
          outAudio.currentTime = outgoingTime;
        }
      } catch {
        // Ignore seek timing issues if near end
      }

      const now = audioCtx.currentTime;
      outGain.gain.cancelScheduledValues(now);
      outGain.gain.setValueAtTime(outgoingGain, now);
      outGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);

      outAudio.play().catch(() => disposeOutgoingDeck(deck));

      deck.cleanupTimer = window.setTimeout(() => {
        disposeOutgoingDeck(deck);
      }, fadeSec * 1000 + 250);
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
    playCurrentTrack(0, true);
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
        playCurrentTrack(0, true);
        return;
      }
    }

    if (currentIndex.value > 0) {
      currentTrackId.value = tracks.value[currentIndex.value - 1].id;
    } else if (repeatMode.value === "all" && tracks.value.length > 0) {
      currentTrackId.value = tracks.value[tracks.value.length - 1].id;
    }
    currentTime.value = 0;
    playCurrentTrack(0, true);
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
      playCurrentTrack(fadeInDuration, true);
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
    playCurrentTrack(fadeInDuration, true);
  }

  function handleTrackRemoved(removedId: string, removedIndex: number) {
    historyIds.value = historyIds.value.filter((id) => id !== removedId);
    if (currentTrackId.value !== removedId) return;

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
    audio.currentTime = time;
    currentTime.value = time;
  }

  function onTimeUpdate() {
    const audio = audioRef.value;
    if (!audio) return;
    currentTime.value = audio.currentTime;

    const track = currentTrack.value;
    if (!track || !isPlaying.value) return;

    const analysis = settings.value.skipEmptySections
      ? getCachedTrackAnalysis(track.id)
      : null;

    const trackDuration =
      duration.value > 0 ? duration.value : (analysis?.duration ?? 0);

    const effectiveEnd =
      settings.value.skipEmptySections &&
      analysis &&
      analysis.trailingSilenceStart > 0 &&
      analysis.trailingSilenceStart < trackDuration - 0.1
        ? analysis.trailingSilenceStart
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
      analysis.trailingSilenceStart < trackDuration - 0.1 &&
      audio.currentTime >= analysis.trailingSilenceStart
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
    () => [settings.value.eqEnabled, settings.value.eqBands],
    () => {
      applyEqSettings();
    },
    { deep: true }
  );

  watch(
    () => settings.value.equalizeVolume,
    () => {
      applyGain();
      if (settings.value.equalizeVolume && currentTrack.value) {
        runTrackAnalysis(currentTrack.value);
      }
    }
  );

  watch(
    () => settings.value.skipEmptySections,
    (enabled) => {
      if (enabled && currentTrack.value) {
        runTrackAnalysis(currentTrack.value);
      }
    }
  );

  onBeforeUnmount(() => {
    stopOutgoingCrossfades();
    if (audioCtx && audioCtx.state !== "closed") {
      audioCtx.close().catch(() => {});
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
