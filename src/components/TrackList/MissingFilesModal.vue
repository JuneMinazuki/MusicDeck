<script setup lang="ts">
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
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

async function handleReselect(track: ImportedMdeckTrack) {
  const selected = await openFileDialog({
    title: `Locate "${track.name}"`,
    multiple: false,
    filters: [
      {
        name: "Audio Files",
        extensions: ["mp3", "wav", "ogg", "flac", "aac", "m4a", "opus", "webm"],
      },
    ],
  });

  if (selected && !Array.isArray(selected)) {
    emit("reselect", track.id, selected);
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
  >
    <div class="w-full max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl text-zinc-100">
      <div class="flex items-center justify-between mb-2">
        <h2 class="text-base font-semibold tracking-tight text-amber-400">
          Missing Audio Files ({{ props.missingTracks.length }})
        </h2>
      </div>

      <p class="text-xs text-zinc-400 mb-4">
        Some audio files from this .mdeck could not be found at their saved paths. You can reselect their new location or remove them from the import.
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

          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              class="px-2.5 py-1 text-xs font-medium rounded-md bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition-colors"
              @click="handleReselect(track)"
            >
              Reselect
            </button>
            <button
              type="button"
              class="px-2.5 py-1 text-xs font-medium rounded-md bg-red-950/60 text-red-400 border border-red-900/50 hover:bg-red-900/60 transition-colors"
              @click="emit('remove', track.id)"
            >
              Remove
            </button>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors"
          @click="emit('close')"
        >
          Cancel Import
        </button>
        <button
          type="button"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
          @click="emit('confirm')"
        >
          {{ props.missingTracks.length === 0 ? "Finish Import" : "Import Remaining" }}
        </button>
      </div>
    </div>
  </div>
</template>
