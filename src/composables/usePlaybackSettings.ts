import { ref, watch } from "vue";

export type TimeDisplayMode = "current" | "remaining";

export type EqPresetId =
  | "flat"
  | "bass_boost"
  | "vocal"
  | "rock"
  | "pop"
  | "treble_boost"
  | "custom";

export interface EqBandConfig {
  frequency: number;
  label: string;
  type: BiquadFilterType;
}

export const EQ_BANDS: EqBandConfig[] = [
  { frequency: 60, label: "60Hz", type: "lowshelf" },
  { frequency: 230, label: "230Hz", type: "peaking" },
  { frequency: 910, label: "910Hz", type: "peaking" },
  { frequency: 3600, label: "3.6kHz", type: "peaking" },
  { frequency: 14000, label: "14kHz", type: "highshelf" },
];

export const EQ_PRESETS: Record<Exclude<EqPresetId, "custom">, { label: string; gains: number[] }> = {
  flat: { label: "Flat", gains: [0, 0, 0, 0, 0] },
  bass_boost: { label: "Bass Boost", gains: [6, 4, 0, 0, 0] },
  vocal: { label: "Vocal", gains: [-2, 0, 4, 3, 1] },
  rock: { label: "Rock", gains: [5, 2, -1, 3, 4] },
  pop: { label: "Pop", gains: [-1, 2, 4, 2, -1] },
  treble_boost: { label: "Treble Boost", gains: [0, 0, 1, 4, 6] },
};

export interface PlaybackSettings {
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  eqEnabled: boolean;
  eqPreset: EqPresetId;
  eqBands: number[];
  autoPlayNext: boolean;
  equalizeVolume: boolean;
  timeDisplayMode: TimeDisplayMode;
  skipEmptySections: boolean;
}

const STORAGE_KEY = "musicdeck:playback-settings";

const DEFAULT_SETTINGS: PlaybackSettings = {
  crossfadeEnabled: false,
  crossfadeDuration: 4,
  eqEnabled: false,
  eqPreset: "flat",
  eqBands: [0, 0, 0, 0, 0],
  autoPlayNext: true,
  equalizeVolume: false,
  timeDisplayMode: "current",
  skipEmptySections: false,
};

function loadSettings(): PlaybackSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, eqBands: [...DEFAULT_SETTINGS.eqBands] };
    const parsed = JSON.parse(raw) as Partial<PlaybackSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      eqBands:
        Array.isArray(parsed.eqBands) && parsed.eqBands.length === EQ_BANDS.length
          ? parsed.eqBands.map((v) => (typeof v === "number" ? Math.max(-12, Math.min(12, v)) : 0))
          : [...DEFAULT_SETTINGS.eqBands],
    };
  } catch {
    return { ...DEFAULT_SETTINGS, eqBands: [...DEFAULT_SETTINGS.eqBands] };
  }
}

const settings = ref<PlaybackSettings>(loadSettings());

watch(
  settings,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val));
    } catch {
      // Ignore storage quota errors
    }
  },
  { deep: true }
);

export function usePlaybackSettings() {
  function setEqPreset(preset: EqPresetId) {
    settings.value.eqPreset = preset;
    if (preset !== "custom") {
      settings.value.eqBands = [...EQ_PRESETS[preset].gains];
    }
  }

  function setEqBand(index: number, gain: number) {
    const clamped = Math.max(-12, Math.min(12, gain));
    const next = [...settings.value.eqBands];
    next[index] = clamped;
    settings.value.eqBands = next;
    settings.value.eqPreset = "custom";
  }

  function toggleTimeDisplayMode() {
    settings.value.timeDisplayMode =
      settings.value.timeDisplayMode === "current" ? "remaining" : "current";
  }

  return {
    settings,
    setEqPreset,
    setEqBand,
    toggleTimeDisplayMode,
  };
}
