import { ref, watch } from "vue";

export interface QueueSettings {
  autoAddImportedToQueue: boolean;
}

const STORAGE_KEY = "musicdeck:queue-settings";

const DEFAULT_SETTINGS: QueueSettings = {
  autoAddImportedToQueue: false,
};

function loadSettings(): QueueSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<QueueSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const settings = ref<QueueSettings>(loadSettings());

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

export function useQueueSettings() {
  function toggleAutoAddImportedToQueue() {
    settings.value.autoAddImportedToQueue =
      !settings.value.autoAddImportedToQueue;
  }

  return {
    settings,
    toggleAutoAddImportedToQueue,
  };
}
