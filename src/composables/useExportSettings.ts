import { ref, watch } from "vue";

export interface ExportSettings {
  embedAudio: boolean;
  compress: boolean;
}

const STORAGE_KEY = "musicdeck:export-settings";

function loadSettings(): ExportSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ExportSettings>;
      return {
        embedAudio: parsed.embedAudio ?? false,
        compress: parsed.compress ?? true,
      };
    }
  } catch {
    // Ignore invalid stored JSON
  }
  return {
    embedAudio: false,
    compress: true,
  };
}

const settings = ref<ExportSettings>(loadSettings());

watch(
  settings,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val));
    } catch {
      // Ignore storage errors
    }
  },
  { deep: true }
);

export function useExportSettings() {
  return {
    settings,
  };
}
