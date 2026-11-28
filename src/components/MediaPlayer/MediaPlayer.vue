<script setup lang="ts">
import type { Track } from "../../types";
import { formatTime } from "../../utils/audio";

defineProps<{
  track: Track | null;
  nextTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  hasPrev: boolean;
  hasNext: boolean;
}>();

const emit = defineEmits<{
  togglePlay: [];
  prev: [];
  next: [];
  seek: [time: number];
  "update:volume": [volume: number];
}>();

function onSeekInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit("seek", Number(target.value));
}

function onVolumeInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit("update:volume", Number(target.value));
}
</script>

<template>
  <aside
    class="w-80 shrink-0 border-r border-zinc-800 bg-zinc-900/50 p-6 flex flex-col justify-between select-none"
  >
    <!-- Current Track & Up Next -->
    <div class="space-y-6 mt-2">
      <div>
        <span class="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          {{ track ? (isPlaying ? "Now Playing" : "Paused") : "Now Playing" }}
        </span>
        <h2
          class="text-base font-medium text-zinc-100 truncate mt-1.5"
          :title="track?.name ?? 'No track selected'"
        >
          {{ track ? track.name : "No track selected" }}
        </h2>
        <p v-if="!track" class="text-xs text-zinc-500 mt-1">
          Add audio on the right
        </p>
      </div>

      <!-- Up Next -->
      <div class="pt-4 border-t border-zinc-800/70">
        <span class="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Next Up
        </span>
        <p
          v-if="nextTrack"
          class="text-xs text-zinc-300 truncate mt-1.5"
          :title="nextTrack.name"
        >
          {{ nextTrack.name }}
        </p>
        <p v-else class="text-xs text-zinc-600 mt-1.5">
          No upcoming track
        </p>
      </div>
    </div>

    <!-- Controls -->
    <div class="space-y-5">
      <!-- Seek Bar -->
      <div class="space-y-1.5">
        <input
          type="range"
          min="0"
          :max="duration || 0"
          step="0.1"
          :value="currentTime"
          :disabled="!track"
          @input="onSeekInput"
          class="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed"
        />
        <div class="flex justify-between text-[11px] text-zinc-500 tabular-nums">
          <span>{{ formatTime(currentTime) }}</span>
          <span>{{ formatTime(duration) }}</span>
        </div>
      </div>

      <!-- Playback Buttons -->
      <div class="flex items-center justify-center gap-5">
        <button
          type="button"
          :disabled="!hasPrev"
          @click="emit('prev')"
          title="Previous"
          class="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-zinc-800 transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
          </svg>
        </button>

        <button
          type="button"
          :disabled="!track"
          @click="emit('togglePlay')"
          :title="isPlaying ? 'Pause' : 'Play'"
          class="w-12 h-12 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition flex items-center justify-center shadow disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
        >
          <svg
            v-if="isPlaying"
            class="w-5 h-5"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
          </svg>
          <svg
            v-else
            class="w-5 h-5 ml-0.5"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>

        <button
          type="button"
          :disabled="!hasNext"
          @click="emit('next')"
          title="Next"
          class="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-zinc-800 transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
          </svg>
        </button>
      </div>

      <!-- Volume -->
      <div class="flex items-center gap-2.5 pt-1">
        <svg
          class="w-4 h-4 text-zinc-400 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path v-if="volume > 0" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="volume"
          @input="onVolumeInput"
          aria-label="Volume"
          class="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-300"
        />
      </div>
    </div>
  </aside>
</template>
