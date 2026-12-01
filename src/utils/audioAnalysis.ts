export interface TrackAudioAnalysis {
  /** Linear gain multiplier to normalize track loudness toward target (-14 dBFS). */
  normalizationGain: number;
  /** Time in seconds where leading silence ends (0 if none). */
  leadingSilenceEnd: number;
  /** Time in seconds where trailing silence begins (equal to duration if none). */
  trailingSilenceStart: number;
  /** Total decoded duration in seconds. */
  duration: number;
}

const TARGET_DBFS = -14;
const SILENCE_THRESHOLD_LINEAR = 0.0056; // ~ -45 dBFS
const MIN_GAIN_DB = -12;
const MAX_GAIN_DB = 12;

const analysisCache = new Map<string, TrackAudioAnalysis>();
const pendingAnalyses = new Map<string, Promise<TrackAudioAnalysis | null>>();

let sharedOfflineCtx: AudioContext | null = null;

function getAnalysisAudioContext(audioContext?: AudioContext | null): AudioContext {
  if (audioContext && audioContext.state !== "closed") {
    return audioContext;
  }
  if (!sharedOfflineCtx || sharedOfflineCtx.state === "closed") {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedOfflineCtx = new Ctx();
  }
  return sharedOfflineCtx;
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getCachedTrackAnalysis(trackId: string): TrackAudioAnalysis | null {
  return analysisCache.get(trackId) ?? null;
}

export async function analyzeTrackAudio(
  trackId: string,
  src: string,
  audioContext?: AudioContext | null
): Promise<TrackAudioAnalysis | null> {
  const cached = analysisCache.get(trackId);
  if (cached) return cached;

  const existing = pendingAnalyses.get(trackId);
  if (existing) return existing;

  const promise = (async (): Promise<TrackAudioAnalysis | null> => {
    try {
      const response = await fetch(src);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();

      const ctx = getAnalysisAudioContext(audioContext);
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const { numberOfChannels, length, sampleRate, duration } = audioBuffer;
      if (length === 0 || sampleRate === 0) return null;

      // Sample stride (~1000 samples/sec) for fast RMS and silence detection
      const stride = Math.max(1, Math.floor(sampleRate / 1000));
      let sumSquares = 0;
      let sampleCount = 0;

      let firstNonSilentIndex = length;
      let lastNonSilentIndex = 0;

      for (let ch = 0; ch < numberOfChannels; ch++) {
        const data = audioBuffer.getChannelData(ch);

        for (let i = 0; i < length; i += stride) {
          const sample = data[i];
          const abs = Math.abs(sample);
          sumSquares += sample * sample;
          sampleCount++;

          if (abs > SILENCE_THRESHOLD_LINEAR) {
            if (i < firstNonSilentIndex) firstNonSilentIndex = i;
            if (i > lastNonSilentIndex) lastNonSilentIndex = i;
          }
        }
      }

      const rms = sampleCount > 0 ? Math.sqrt(sumSquares / sampleCount) : 0;
      const rmsDb = rms > 0 ? 20 * Math.log10(rms) : TARGET_DBFS;
      const gainDb = clamp(TARGET_DBFS - rmsDb, MIN_GAIN_DB, MAX_GAIN_DB);
      const normalizationGain = dbToLinear(gainDb);

      const leadingSilenceEnd =
        firstNonSilentIndex < length ? firstNonSilentIndex / sampleRate : 0;
      const trailingSilenceStart =
        lastNonSilentIndex > 0
          ? Math.min(duration, (lastNonSilentIndex + stride) / sampleRate)
          : duration;

      const result: TrackAudioAnalysis = {
        normalizationGain,
        leadingSilenceEnd,
        trailingSilenceStart,
        duration,
      };
      analysisCache.set(trackId, result);
      return result;
    } catch {
      return null;
    } finally {
      pendingAnalyses.delete(trackId);
    }
  })();

  pendingAnalyses.set(trackId, promise);
  return promise;
}
