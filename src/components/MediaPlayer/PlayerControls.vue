<script setup lang="ts">
import type { RepeatMode } from "../../types";

defineProps<{
  hasTrack: boolean;
  isPlaying: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  isRandom: boolean;
  repeatMode: RepeatMode;
}>();

defineEmits<{
  toggleRandom: [];
  prev: [];
  togglePlay: [];
  next: [];
  cycleRepeat: [];
}>();
</script>

<template>
  <div class="flex items-center justify-center gap-3">
    <!-- Randomize -->
    <button
      type="button"
      :disabled="!hasTrack"
      @click="$emit('toggleRandom')"
      title="Randomize"
      :class="
        isRandom
          ? 'text-zinc-100 bg-zinc-800'
          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
      "
      class="p-2 rounded-full transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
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
        <polyline points="16 3 21 3 21 8" />
        <line x1="4" y1="20" x2="21" y2="3" />
        <polyline points="21 16 21 21 16 21" />
        <line x1="15" y1="15" x2="21" y2="21" />
        <line x1="4" y1="4" x2="9" y2="9" />
      </svg>
    </button>

    <!-- Previous -->
    <button
      type="button"
      :disabled="!hasPrev"
      @click="$emit('prev')"
      title="Previous"
      class="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-zinc-800 transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
    >
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
      </svg>
    </button>

    <!-- Play / Pause -->
    <button
      type="button"
      :disabled="!hasTrack"
      @click="$emit('togglePlay')"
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

    <!-- Next -->
    <button
      type="button"
      :disabled="!hasNext"
      @click="$emit('next')"
      title="Next"
      class="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-zinc-800 transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
    >
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
      </svg>
    </button>

    <!-- Repeat Off / All / One -->
    <button
      type="button"
      :disabled="!hasTrack"
      @click="$emit('cycleRepeat')"
      :title="
        repeatMode === 'one'
          ? 'Repeat This Song'
          : repeatMode === 'all'
            ? 'Loop Queue'
            : 'Repeat Off'
      "
      :class="
        repeatMode !== 'off'
          ? 'text-zinc-100 bg-zinc-800'
          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
      "
      class="relative p-2 rounded-full transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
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
        <polyline points="17 1 21 5 17 9" />
        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
        <polyline points="7 23 3 19 7 15" />
        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
      </svg>
      <span
        v-if="repeatMode === 'one'"
        class="absolute -top-0.5 -right-0.5 text-[9px] font-bold leading-none px-1 py-0.5 rounded bg-zinc-100 text-zinc-950"
      >
        1
      </span>
    </button>
  </div>
</template>
