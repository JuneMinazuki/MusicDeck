import { computed, nextTick, ref, watch, type Ref } from "vue";
import type { RepeatMode, Track } from "../types";
import { EQ_BANDS, usePlaybackSettings } from "./usePlaybackSettings";
import { analyzeTrackAudio, getCachedTrackAnalysis } from "../utils/audioAnalysis";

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
  let isCrossfading = false;
  let crossfadeTriggeredForTrackId: string | null = null;
  let outgoingAudioEl: HTMLAudioElement | null = null;
  let outgoingSourceNode: MediaElementAudioSourceNode | null = null;
  let outgoingGainNode: GainNode | null = null;
  let outgoingCleanupTimer: number | null = null;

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
    if (isRandom.value) return null; // Avoid re-rolling on every render
    if (currentIndex.value < tracks.value.length - 1) {
      return tracks.value[currentIndex.value + 1];
    }
    if (repeatMode.value === "all") {
      return tracks.value[0];
    }
    return null;
  });

  async function runTrackAnalysis(track: Track) {
    const analysis = await analyzeTrackAudio(track.id, track.url, audioCtx);
    if (!analysis || currentTrackId.value !== track.id) return;

    if (settings.value.equalizeVolume) {
      applyGain();
    }
    if (
      settings.value.skipEmptySections &&
      audioRef.value &&
      analysis.leadingSilenceEnd > 0.1 &&
      audioRef.value.currentTime < analysis.leadingSilenceEnd
    ) {
      audioRef.value.currentTime = analysis.leadingSilenceEnd;
      currentTime.value = analysis.leadingSilenceEnd;
    }
  }

  async function playCurrentTrack(fadeInDuration = 0) {
    await nextTick();
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;

    ensureAudioGraph(audio);
    crossfadeTriggeredForTrackId = null;

    if (mainGainNode && audioCtx) {
      const now = audioCtx.currentTime;
      const target = computeTargetGain();
      mainGainNode.gain.cancelScheduledValues(now);
      if (fadeInDuration > 0) {
        mainGainNode.gain.setValueAtTime(0.0001, now);
        mainGainNode.gain.linearRampToValueAtTime(target, now + fadeInDuration);
      } else {
        mainGainNode.gain.setValueAtTime(target, now);
      }
    } else {
      audio.volume = volume.value;
    }

    const track = currentTrack.value;
    runTrackAnalysis(track);

    try {
      await audio.play();
      isPlaying.value = true;
    } catch {
      isPlaying.value = false;
    }
  }

  function stopOutgoingCrossfade() {
    if (outgoingCleanupTimer !== null) {
      window.clearTimeout(outgoingCleanupTimer);
      outgoingCleanupTimer = null;
    }
    if (outgoingAudioEl) {
      outgoingAudioEl.pause();
      outgoingAudioEl.src = "";
    }
    isCrossfading = false;
  }

  function triggerCrossfadeToNext() {
    const outgoingTrack = currentTrack.value;
    const audio = audioRef.value;
    if (!outgoingTrack || !audio || !audioCtx || !mainGainNode) {
      playNext(true);
      return;
    }

    isCrossfading = true;
    const fadeSec = Math.max(1, Math.min(12, settings.value.crossfadeDuration));
    const outgoingTime = audio.currentTime;
    const outgoingGain = computeTargetGain(outgoingTrack.id);

    // Prepare outgoing audio element for smooth fade-out
    stopOutgoingCrossfade();
    isCrossfading = true;

    if (!outgoingAudioEl) {
      outgoingAudioEl = new Audio();
      outgoingSourceNode = audioCtx.createMediaElementSource(outgoingAudioEl);
      outgoingGainNode = audioCtx.createGain();
      outgoingSourceNode.connect(outgoingGainNode);
      outgoingGainNode.connect(audioCtx.destination);
    }

    outgoingAudioEl.src = outgoingTrack.url;
    outgoingAudioEl.currentTime = outgoingTime;
    if (outgoingGainNode) {
      const now = audioCtx.currentTime;
      outgoingGainNode.gain.cancelScheduledValues(now);
      outgoingGainNode.gain.setValueAtTime(outgoingGain, now);
      outgoingGainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    }
    outgoingAudioEl.play().catch(() => {});

    outgoingCleanupTimer = window.setTimeout(() => {
      stopOutgoingCrossfade();
    }, fadeSec * 1000 + 100);

    // Advance primary deck and fade in
    playNext(true, fadeSec);
  }

  function selectTrack(id: string) {
    stopOutgoingCrossfade();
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
    stopOutgoingCrossfade();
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

  function playNext(fromEnded = false, fadeInDuration = 0) {
    if (fadeInDuration === 0) {
      stopOutgoingCrossfade();
    }

    if (fromEnded && repeatMode.value === "one" && currentTrack.value) {
      currentTime.value = 0;
      if (audioRef.value) audioRef.value.currentTime = 0;
      playCurrentTrack(fadeInDuration);
      return;
    }

    if (fromEnded && !settings.value.autoPlayNext) {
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
      playCurrentTrack(fadeInDuration);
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
    playCurrentTrack(fadeInDuration);
  }

  function handleTrackRemoved(removedId: string, removedIndex: number) {
    historyIds.value = historyIds.value.filter((id) => id !== removedId);
    if (currentTrackId.value !== removedId) return;

    stopOutgoingCrossfade();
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
    const audio = audioRef.value;
    if (!audio) return;
    currentTime.value = audio.currentTime;

    const track = currentTrack.value;
    if (!track || !isPlaying.value) return;

    const analysis = getCachedTrackAnalysis(track.id);
    const effectiveEnd =
      settings.value.skipEmptySections && analysis
        ? analysis.trailingSilenceStart
        : duration.value;

    // Crossfade check (auto-transitions only)
    if (
      settings.value.crossfadeEnabled &&
      settings.value.autoPlayNext &&
      !isCrossfading &&
      crossfadeTriggeredForTrackId !== track.id &&
      repeatMode.value !== "one" &&
      (hasNext.value || Boolean(options?.getNextTrack?.())) &&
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
      analysis.trailingSilenceStart < duration.value - 0.1 &&
      audio.currentTime >= analysis.trailingSilenceStart
    ) {
      playNext(true);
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
    }
  );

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
