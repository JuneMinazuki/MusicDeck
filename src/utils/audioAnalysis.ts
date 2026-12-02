export interface TrackAudioAnalysis {
  /** Time in seconds where leading silence ends (0 if none). */
  leadingSilenceEnd: number;
  /** Time in seconds where trailing silence begins (equal to duration if none). */
  trailingSilenceStart: number;
  /** Total decoded duration in seconds. */
  duration: number;
}

const SILENCE_THRESHOLD_LINEAR = 0.0056; // ~ -45 dBFS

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

      // Sample stride (~1000 samples/sec) for fast silence detection
      const stride = Math.max(1, Math.floor(sampleRate / 1000));
      let firstNonSilentIndex = length;

      // Scan forward only until the earliest non-silent sample across channels
      for (let ch = 0; ch < numberOfChannels; ch++) {
        const data = audioBuffer.getChannelData(ch);
        for (let i = 0; i < firstNonSilentIndex; i += stride) {
          if (Math.abs(data[i]) > SILENCE_THRESHOLD_LINEAR) {
            firstNonSilentIndex = i;
            break;
          }
        }
      }

      let lastNonSilentIndex = 0;
      if (firstNonSilentIndex < length) {
        lastNonSilentIndex = firstNonSilentIndex;
        const lastAlignedIndex = Math.floor((length - 1) / stride) * stride;
        // Scan backward only until the latest non-silent sample across channels
        for (let ch = 0; ch < numberOfChannels; ch++) {
          const data = audioBuffer.getChannelData(ch);
          for (let i = lastAlignedIndex; i > lastNonSilentIndex; i -= stride) {
            if (Math.abs(data[i]) > SILENCE_THRESHOLD_LINEAR) {
              lastNonSilentIndex = i;
              break;
            }
          }
        }
      }

      const leadingSilenceEnd =
        firstNonSilentIndex < length ? firstNonSilentIndex / sampleRate : 0;
      const trailingSilenceStart =
        lastNonSilentIndex > 0
          ? Math.min(duration, (lastNonSilentIndex + stride) / sampleRate)
          : duration;

      const result: TrackAudioAnalysis = {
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
