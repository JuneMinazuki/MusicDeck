<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import MediaPlayer from "./components/MediaPlayer/MediaPlayer.vue";
import TabContainer from "./components/TabContainer/TabContainer.vue";
import SettingsModal from "./components/Setting/SettingsModal.vue";
import ImportModeModal from "./components/TrackList/ImportModeModal.vue";
import MissingFilesModal from "./components/TrackList/MissingFilesModal.vue";
import { useAudioPlayer } from "./composables/useAudioPlayer";
import { useExportSettings } from "./composables/useExportSettings";
import { useMdeck } from "./composables/useMdeck";
import { useQueueState } from "./composables/useQueueState";
import { useTrackLibrary } from "./composables/useTrackLibrary";
import type {
  ImportMdeckResult,
  ImportedMdeckTrack,
  MdeckImportMode,
  Track,
} from "./types";

const {
  tracks,
  customDirectories,
  createDirectory,
  renameDirectory,
  deleteDirectory,
  moveTrackToDir,
  reorderTracks,
  moveDirectoryToSlot,
  addGroupedAudio,
  addPaths,
  removeTrackById,
  loadMdeckData,
} = useTrackLibrary((firstTrackId) => {
  if (!currentTrackId.value) {
    currentTrackId.value = firstTrackId;
  }
});

const audioRef = ref<HTMLAudioElement | null>(null);
const getNextTrackRef = ref<(() => Track | null) | null>(null);
const consumePlayNextRef = ref<((trackId: string) => void) | null>(null);

const {
  currentTrackId,
  isPlaying,
  currentTime,
  duration,
  volume,
  isRandom,
  repeatMode,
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
} = useAudioPlayer(tracks, audioRef, {
  getNextTrack: () => getNextTrackRef.value?.() ?? null,
  consumePlayNextTrack: (trackId) => consumePlayNextRef.value?.(trackId),
});

function removeTrack(id: string) {
  const result = removeTrackById(id);
  if (result) {
    handleTrackRemoved(id, result.idx);
  }
}

const defaultOrderedTracks = computed<Track[]>(() => {
  const dirOrder = new Map<string, number>();

  for (const d of customDirectories.value) {
    if (typeof d.order === "number") dirOrder.set(d.path, d.order);
  }
  for (const t of tracks.value) {
    if (t.dirPath && typeof t.order === "number") {
      dirOrder.set(
        t.dirPath,
        Math.min(dirOrder.get(t.dirPath) ?? t.order, t.order)
      );
    }
  }

  return [...tracks.value].sort(
    (a, b) =>
      (a.dirPath ? dirOrder.get(a.dirPath) ?? a.order ?? 0 : a.order ?? 0) -
      (b.dirPath ? dirOrder.get(b.dirPath) ?? b.order ?? 0 : b.order ?? 0)
  );
});

const {
  queueTracks,
  playNextTracks,
  isQueueCustomized,
  nextTrack: queueNextTrack,
  enqueuePlayNext,
  removePlayNext,
  consumePlayNextTrack,
  removeFromQueue,
  resetQueueToList,
  reorderQueue,
  applyRandomQueue,
  ensureTrackInQueue,
} = useQueueState(
  tracks,
  defaultOrderedTracks,
  currentTrackId,
  nextTrack,
  repeatMode
);

function handleSelectTrack(id: string) {
  ensureTrackInQueue(id);
  selectTrack(id);
}

getNextTrackRef.value = () => queueNextTrack.value;
consumePlayNextRef.value = consumePlayNextTrack;

watch(isRandom, (enabled) => {
  applyRandomQueue(enabled, currentTrackId.value);
});

const settingsOpen = ref(false);

const { settings: exportSettings } = useExportSettings();
const { exportMdeckWithDialog, pickMdeckFile, importMdeckFile } = useMdeck();
const isExporting = ref(false);

const pendingImportResult = ref<ImportMdeckResult | null>(null);
const pendingImportMode = ref<MdeckImportMode>("replace");
const importModeModalOpen = ref(false);
const missingFilesModalOpen = ref(false);

const missingTracks = computed<ImportedMdeckTrack[]>(() =>
  (pendingImportResult.value?.tracks ?? []).filter((t) => t.missing)
);

async function handleExportMdeckClick() {
  if (isExporting.value || tracks.value.length === 0) return;
  isExporting.value = true;
  try {
    await exportMdeckWithDialog(
      tracks.value,
      customDirectories.value,
      exportSettings.value
    );
  } catch (err) {
    console.error("Failed to export .mdeck:", err);
  } finally {
    isExporting.value = false;
  }
}

async function startImportFromPath(filePath: string) {
  try {
    const result = await importMdeckFile(filePath);
    pendingImportResult.value = result;

    if (tracks.value.length > 0) {
      importModeModalOpen.value = true;
    } else {
      pendingImportMode.value = "replace";
      proceedAfterModeSelection();
    }
  } catch (err) {
    console.error("Failed to import .mdeck:", err);
  }
}

async function handleImportMdeckClick() {
  const filePath = await pickMdeckFile();
  if (filePath) {
    await startImportFromPath(filePath);
  }
}

function handleImportModeSelect(mode: MdeckImportMode) {
  pendingImportMode.value = mode;
  importModeModalOpen.value = false;
  proceedAfterModeSelection();
}

function proceedAfterModeSelection() {
  if (!pendingImportResult.value) return;
  if (missingTracks.value.length > 0) {
    missingFilesModalOpen.value = true;
  } else {
    finalizeImport();
  }
}

function handleReselectMissing(trackId: string, newPath: string) {
  if (!pendingImportResult.value) return;
  const target = pendingImportResult.value.tracks.find((t) => t.id === trackId);
  if (target) {
    target.filePath = newPath;
    target.missing = false;
  }
}

function handleRemoveMissing(trackId: string) {
  if (!pendingImportResult.value) return;
  pendingImportResult.value.tracks = pendingImportResult.value.tracks.filter(
    (t) => t.id !== trackId
  );
}

function finalizeImport() {
  if (!pendingImportResult.value) return;
  loadMdeckData(pendingImportResult.value, pendingImportMode.value);
  pendingImportResult.value = null;
  missingFilesModalOpen.value = false;
}

function cancelImport() {
  pendingImportResult.value = null;
  importModeModalOpen.value = false;
  missingFilesModalOpen.value = false;
}

let unlistenOpenMdeck: (() => void) | null = null;

onMounted(async () => {
  unlistenOpenMdeck = await listen<string>("open-mdeck-file", (event) => {
    if (event.payload) {
      startImportFromPath(event.payload);
    }
  });

  const pendingPath = await invoke<string | null>("take_pending_mdeck");
  if (pendingPath) {
    await startImportFromPath(pendingPath);
  }
});

onUnmounted(() => {
  unlistenOpenMdeck?.();
});
</script>

<template>
  <main class="h-screen w-screen flex overflow-hidden bg-zinc-950 text-zinc-100">
    <MediaPlayer
      :track="currentTrack"
      :next-track="queueNextTrack ?? nextTrack"
      :is-playing="isPlaying"
      :current-time="currentTime"
      :duration="duration"
      :volume="volume"
      :has-prev="hasPrev"
      :has-next="hasNext"
      :is-random="isRandom"
      :repeat-mode="repeatMode"
      @toggle-play="togglePlay"
      @prev="playPrev"
      @next="playNext"
      @seek="seek"
      @update:volume="volume = $event"
      @update:is-random="isRandom = $event"
      @update:repeat-mode="repeatMode = $event"
      @open-settings="settingsOpen = true"
    />

    <TabContainer
      :tracks="tracks"
      :custom-directories="customDirectories"
      :queue-tracks="queueTracks"
      :play-next-tracks="playNextTracks"
      :is-queue-customized="isQueueCustomized"
      :current-track-id="currentTrackId"
      :current-time="currentTime"
      :duration="duration"
      :is-playing="isPlaying"
      @play-next="enqueuePlayNext"
      @remove-play-next="removePlayNext"
      @add-paths="addPaths"
      @add-grouped="addGroupedAudio"
      @create-directory="createDirectory"
      @rename-directory="renameDirectory"
      @delete-directory="deleteDirectory"
      @move-to-dir="moveTrackToDir"
      @select="handleSelectTrack"
      @remove="removeTrack"
      @reorder="reorderTracks"
      @move-directory-to-slot="moveDirectoryToSlot"
      @remove-from-queue="removeFromQueue"
      @reorder-queue="reorderQueue"
      @reset-queue="resetQueueToList"
      @import-mdeck="handleImportMdeckClick"
      @import-mdeck-file="startImportFromPath"
      @export-mdeck="handleExportMdeckClick"
    />

    <SettingsModal
      :open="settingsOpen"
      @close="settingsOpen = false"
    />

    <ImportModeModal
      :open="importModeModalOpen"
      @close="cancelImport"
      @select="handleImportModeSelect"
    />

    <MissingFilesModal
      :open="missingFilesModalOpen"
      :missing-tracks="missingTracks"
      @close="cancelImport"
      @reselect="handleReselectMissing"
      @remove="handleRemoveMissing"
      @confirm="finalizeImport"
    />

    <audio
      ref="audioRef"
      :src="currentTrack?.url"
      preload="auto"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMetadata"
      @ended="onEnded"
    />
  </main>
</template>
