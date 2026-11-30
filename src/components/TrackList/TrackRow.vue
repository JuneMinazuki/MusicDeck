<script setup lang="ts">
import type { Track } from "../../types";
import type { DirDropSlot } from "../../types/trackList";
import { formatTime } from "../../utils/audio";

defineProps<{
  track: Track;
  displayNumber: number;
  queueIndex: number;
  currentTrackId: string | null;
  isPlaying: boolean;
  draggingTrackId: string | null;
  hoverTargetId: string | null;
  dirDropSlot?: DirDropSlot | null;
  inDirectory?: boolean;
}>();

const emit = defineEmits<{
  pointerdown: [event: PointerEvent, queueIndex: number];
  click: [id: string];
  remove: [id: string];
  contextmenu: [event: MouseEvent, trackId: string];
}>();
</script>

<template>
  <li
    :data-track-id="track.id"
    @pointerdown="emit('pointerdown', $event, queueIndex)"
    @click="emit('click', track.id)"
    @contextmenu.stop.prevent="emit('contextmenu', $event, track.id)"
    class="group flex items-center justify-between gap-3 px-2.5 rounded-lg cursor-grab active:cursor-grabbing"
    :class="[
      inDirectory ? 'py-2 transition-colors' : 'py-2.5 transition-all duration-150',
      draggingTrackId === track.id
        ? inDirectory
          ? 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 z-20 relative'
          : 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 shadow-lg shadow-black/50 scale-[1.015] cursor-grabbing z-20 relative'
        : hoverTargetId === track.id
        ? 'bg-zinc-800/60 ring-1 ring-zinc-600'
        : track.id === currentTrackId
        ? 'bg-zinc-800/90 text-zinc-100'
        : inDirectory
        ? 'text-zinc-300 hover:bg-zinc-900'
        : 'text-zinc-300 hover:bg-zinc-900 hover:ring-1 hover:ring-zinc-800',
      !inDirectory &&
      dirDropSlot?.targetKind === 'track' &&
      dirDropSlot.targetId === track.id &&
      !dirDropSlot.placeAfter
        ? 'border-t-2 border-emerald-400 rounded-t-none'
        : '',
      !inDirectory &&
      dirDropSlot?.targetKind === 'track' &&
      dirDropSlot.targetId === track.id &&
      dirDropSlot.placeAfter
        ? 'border-b-2 border-emerald-400 rounded-b-none'
        : '',
    ]"
  >
    <div class="flex items-center gap-2.5 min-w-0">
      <svg
        class="w-3.5 h-3.5 shrink-0 transition-opacity duration-150"
        :class="
          draggingTrackId === track.id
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
          v-if="track.id === currentTrackId && isPlaying"
          class="inline-block w-2 h-2 rounded-full bg-emerald-400"
        />
        <span v-else>{{ displayNumber }}</span>
      </span>
      <span class="text-sm truncate">{{ track.name }}</span>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <span class="text-xs text-zinc-500 tabular-nums">
        {{ formatTime(track.duration, "--:--") }}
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
</template>
