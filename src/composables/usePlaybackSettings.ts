import { ref, watch } from "vue";

export type TimeDisplayMode = "current" | "remaining";

export interface PlaybackSettings {
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  autoPlayNext: boolean;
  dontAutoStart: boolean;
  timeDisplayMode: TimeDisplayMode;
  skipEmptySections: boolean;
}

const STORAGE_KEY = "musicdeck:playback-settings";

const DEFAULT_SETTINGS: PlaybackSettings = {
  crossfadeEnabled: false,
  crossfadeDuration: 4,
  autoPlayNext: true,
  dontAutoStart: false,
  timeDisplayMode: "current",
  skipEmptySections: false,
};

function loadSettings(): PlaybackSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PlaybackSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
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
  function toggleTimeDisplayMode() {
    settings.value.timeDisplayMode =
      settings.value.timeDisplayMode === "current" ? "remaining" : "current";
  }

  return {
    settings,
    toggleTimeDisplayMode,
  };
}
