<script setup lang="ts">
import { ref } from "vue";
import { useQueueDragReorder } from "../../composables/useQueueDragReorder";
import type { Track } from "../../types";
import QueueTrackRow from "./QueueTrackRow.vue";

defineProps<{
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
}>();

const emit = defineEmits<{
  select: [id: string];
  remove: [id: string];
  reorder: [fromIndex: number, toIndex: number];
}>();

const queueListRef = ref<HTMLElement | null>(null);

const { draggingId, didDrag, onRowPointerDown } = useQueueDragReorder(
  queueListRef,
  (from, to) => emit("reorder", from, to)
);

function handleRowClick(id: string) {
  if (!didDrag.value) {
    emit("select", id);
  }
}
</script>

<template>
  <div class="flex-1 overflow-y-auto p-3">
    <div
      v-if="tracks.length === 0"
      class="h-full border border-dashed border-zinc-800 rounded-xl flex flex-col items-center justify-center text-center p-6"
    >
      <p class="text-sm font-medium text-zinc-400">Queue is empty</p>
      <p class="text-xs text-zinc-500 mt-1">
        Add audio files in the List tab to build your playback queue
      </p>
    </div>

    <ul
      ref="queueListRef"
      v-else
      class="space-y-1 select-none"
      :class="{ 'cursor-grabbing': draggingId }"
    >
      <QueueTrackRow
        v-for="(track, index) in tracks"
        :key="track.id"
        :track="track"
        :index="index"
        :is-current="track.id === currentTrackId"
        :is-playing-current="track.id === currentTrackId && isPlaying"
        :is-dragging="draggingId === track.id"
        @pointerdown="onRowPointerDown"
        @select="handleRowClick"
        @remove="emit('remove', $event)"
      />
    </ul>
  </div>
</template>
