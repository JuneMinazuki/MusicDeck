<script setup lang="ts">
import { ref } from "vue";
import type { Track } from "../types";

defineProps<{
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
}>();

const emit = defineEmits<{
  addFiles: [files: FileList | File[]];
  select: [id: string];
  remove: [id: string];
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);

function openFilePicker() {
  fileInputRef.value?.click();
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    emit("addFiles", input.files);
    input.value = "";
  }
}

function onDrop(event: DragEvent) {
  isDragging.value = false;
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    emit("addFiles", files);
  }
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--:--";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
</script>

<template>
  <section
    class="flex-1 flex flex-col min-w-0 bg-zinc-950 relative"
    @dragover.prevent="isDragging = true"
    @dragleave.self.prevent="isDragging = false"
    @drop.prevent="onDrop"
  >
    <!-- Header -->
    <header
      class="flex items-center justify-between px-6 py-4 border-b border-zinc-800/80 shrink-0"
    >
      <div>
        <h1 class="text-sm font-semibold text-zinc-100">Audio List</h1>
        <p class="text-xs text-zinc-500">
          {{ tracks.length }} {{ tracks.length === 1 ? "track" : "tracks" }}
        </p>
      </div>

      <button
        type="button"
        @click="openFilePicker"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium transition cursor-pointer"
      >
        <svg
          class="w-3.5 h-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add Audio
      </button>

      <input
        ref="fileInputRef"
        type="file"
        accept="audio/*"
        multiple
        class="hidden"
        @change="onFileChange"
      />
    </header>

    <!-- Track List or Empty State -->
    <div class="flex-1 overflow-y-auto p-3">
      <div
        v-if="tracks.length === 0"
        @click="openFilePicker"
        class="h-full border border-dashed border-zinc-800 hover:border-zinc-700 rounded-xl flex flex-col items-center justify-center text-center p-6 cursor-pointer transition"
      >
        <svg
          class="w-10 h-10 text-zinc-600 mb-3"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
        <p class="text-sm font-medium text-zinc-300">Drop audio files here</p>
        <p class="text-xs text-zinc-500 mt-1">or click to browse from your computer</p>
      </div>

      <ul v-else class="space-y-1">
        <li
          v-for="(track, index) in tracks"
          :key="track.id"
          @click="emit('select', track.id)"
          class="group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition"
          :class="
            track.id === currentTrackId
              ? 'bg-zinc-800/90 text-zinc-100'
              : 'text-zinc-300 hover:bg-zinc-900'
          "
        >
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-5 text-xs text-center tabular-nums shrink-0 text-zinc-500">
              <span
                v-if="track.id === currentTrackId && isPlaying"
                class="inline-block w-2 h-2 rounded-full bg-emerald-400"
              />
              <span v-else>{{ index + 1 }}</span>
            </span>
            <span class="text-sm truncate">{{ track.name }}</span>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs text-zinc-500 tabular-nums">
              {{ formatDuration(track.duration) }}
            </span>
            <button
              type="button"
              @click.stop="emit('remove', track.id)"
              title="Remove track"
              class="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-zinc-800 opacity-0 group-hover:opacity-100 transition cursor-pointer"
            >
              <svg
                class="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </li>
      </ul>
    </div>

    <!-- Drag Overlay -->
    <div
      v-if="isDragging"
      class="absolute inset-0 bg-zinc-950/80 border-2 border-dashed border-zinc-500 rounded-lg m-2 flex items-center justify-center pointer-events-none"
    >
      <p class="text-sm font-medium text-zinc-200">Drop audio files to add</p>
    </div>
  </section>
</template>
