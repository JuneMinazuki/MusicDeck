<script setup lang="ts">
import type { Track } from "../../types";

defineProps<{
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlayingCurrent: boolean;
  isDragging: boolean;
}>();

const emit = defineEmits<{
  pointerdown: [event: PointerEvent, index: number];
  select: [id: string];
  remove: [id: string];
}>();
</script>

<template>
  <li
    :data-queue-track-id="track.id"
    @pointerdown="emit('pointerdown', $event, index)"
    @click="emit('select', track.id)"
    class="group flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg cursor-grab active:cursor-grabbing"
    :class="[
      isDragging
        ? 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 shadow-lg shadow-black/50 scale-[1.015] z-20 relative'
        : isCurrent
        ? 'bg-zinc-800/90 text-zinc-100 transition-colors duration-150'
        : 'text-zinc-300 hover:bg-zinc-900 hover:ring-1 hover:ring-zinc-800 transition-colors duration-150',
    ]"
  >
    <div class="flex items-center gap-2.5 min-w-0">
      <svg
        class="w-3.5 h-3.5 shrink-0 transition-opacity duration-150"
        :class="
          isDragging
            ? 'opacity-100 text-emerald-400'
            : 'opacity-0 group-hover:opacity-100 text-zinc-500 group-hover:text-zinc-300'
        "
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <circle cx="9" cy="6" r="1.5" />
        <circle cx="15" cy="6" r="1.5" />
        <circle cx="9" cy="12" r="1.5" />
        <circle cx="15" cy="12" r="1.5" />
        <circle cx="9" cy="18" r="1.5" />
        <circle cx="15" cy="18" r="1.5" />
      </svg>

      <span class="w-5 text-xs text-center tabular-nums shrink-0 text-zinc-500">
        <span
          v-if="isPlayingCurrent"
          class="inline-block w-2 h-2 rounded-full bg-emerald-400"
        />
        <span v-else>{{ index + 1 }}</span>
      </span>

      <span class="text-sm truncate">{{ track.name }}</span>
    </div>

    <button
      type="button"
      @click.stop="emit('remove', track.id)"
      title="Remove from queue"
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
  </li>
</template>
