<script setup lang="ts">
import { ref, watch } from "vue";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useMissingFolderMatch } from "../../composables/useMissingFolderMatch";
import type { ImportedMdeckTrack } from "../../types";

const props = defineProps<{
  open: boolean;
  missingTracks: ImportedMdeckTrack[];
}>();

const emit = defineEmits<{
  close: [];
  reselect: [trackId: string, newPath: string];
  remove: [trackId: string];
  confirm: [];
}>();

const { isScanning, matchTracksInFolder } = useMissingFolderMatch();
const statusMessage = ref<string | null>(null);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      statusMessage.value = null;
    }
  }
);

async function handleSearchFolder() {
  if (isScanning.value || props.missingTracks.length === 0) return;

  const selectedFolder = await openDialog({
    directory: true,
    multiple: false,
    title: "Select folder containing missing audio files",
  });

  if (!selectedFolder || Array.isArray(selectedFolder)) return;

  statusMessage.value = null;
  const matchedCount = await matchTracksInFolder(
    selectedFolder,
    props.missingTracks,
    (trackId, matchedPath) => emit("reselect", trackId, matchedPath)
  );

  statusMessage.value =
    matchedCount > 0
      ? `Matched ${matchedCount} ${matchedCount === 1 ? "file" : "files"} in selected folder.`
      : "No matching audio files found in that folder.";
}

function handleClose() {
  statusMessage.value = null;
  emit("close");
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
  >
    <div class="w-full max-w-2xl rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl text-zinc-100">
      <div class="flex items-center justify-between gap-3 mb-2">
        <h2 class="text-base font-semibold tracking-tight text-amber-400">
          Missing Audio Files ({{ props.missingTracks.length }})
        </h2>
      </div>

      <p class="text-xs text-zinc-400 mb-3">
        Some audio files from this .mdeck could not be found.
      </p>

      <p
        v-if="statusMessage"
        class="text-xs mb-3"
        :class="statusMessage.startsWith('Matched') ? 'text-emerald-400' : 'text-zinc-400'"
      >
        {{ statusMessage }}
      </p>

      <div class="max-h-64 overflow-y-auto space-y-2 mb-5 pr-1">
        <div
          v-for="track in props.missingTracks"
          :key="track.id"
          class="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60"
        >
          <div class="min-w-0 flex-1">
            <div class="text-sm font-medium text-zinc-200 truncate">{{ track.name }}</div>
            <div class="text-[11px] text-zinc-500 truncate" :title="track.filePath">
              {{ track.filePath }}
            </div>
          </div>

          <button
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded-md bg-red-950/60 text-red-400 border border-red-900/50 hover:bg-red-900/60 transition-colors cursor-pointer shrink-0"
            @click="emit('remove', track.id)"
          >
            Remove
          </button>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          :disabled="isScanning || props.missingTracks.length === 0"
          class="px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-800 text-zinc-100 hover:bg-zinc-700 disabled:opacity-50 disabled:pointer-events-none transition-colors cursor-pointer"
          @click="handleSearchFolder"
        >
          {{ isScanning ? "Searching..." : "Search folder" }}
        </button>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
            @click="handleClose"
          >
            Cancel
          </button>
          <button
            type="button"
            class="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 transition-colors cursor-pointer"
            @click="emit('confirm')"
          >
            Import
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
