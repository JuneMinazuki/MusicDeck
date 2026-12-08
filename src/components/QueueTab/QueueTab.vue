<script setup lang="ts">
import { computed, ref } from "vue";
import { useQueueDragReorder } from "../../composables/useQueueDragReorder";
import type { RepeatMode, Track } from "../../types";
import QueueTrackRow from "./QueueTrackRow.vue";
import QueueSummaryBar from "./QueueSummaryBar.vue";

const props = defineProps<{
  tracks: Track[];
  playNextTracks: Track[];
  currentTrackId: string | null;
  currentTime?: number;
  activeDuration?: number;
  isPlaying: boolean;
  repeatMode?: RepeatMode;
}>();

const emit = defineEmits<{
  select: [id: string];
  remove: [id: string];
  removePlayNext: [id: string];
  reorder: [fromIndex: number, toIndex: number];
}>();

const queueListRef = ref<HTMLElement | null>(null);

const playNextIdSet = computed(
  () => new Set(props.playNextTracks.map((t) => t.id))
);

const currentTrack = computed(
  () => props.tracks.find((t) => t.id === props.currentTrackId) ?? null
);

// Only tracks after currentTrackId in the queue, not in playNext
const upcomingQueueEntries = computed(() => {
  const currentIdx = props.tracks.findIndex(
    (t) => t.id === props.currentTrackId
  );

  const orderedAfterCurrent =
    currentIdx >= 0
      ? [
          ...props.tracks.slice(currentIdx + 1).map((track, offset) => ({
            track,
            originalIndex: currentIdx + 1 + offset,
          })),
          ...(props.repeatMode === "all"
            ? props.tracks.slice(0, currentIdx).map((track, idx) => ({
                track,
                originalIndex: idx,
              }))
            : []),
        ]
      : props.tracks.map((track, originalIndex) => ({
          track,
          originalIndex,
        }));

  return orderedAfterCurrent.filter(
    ({ track }) =>
      track.id !== props.currentTrackId && !playNextIdSet.value.has(track.id)
  );
});

const { draggingId, didDrag, onRowPointerDown } = useQueueDragReorder(
  queueListRef,
  (from, to) => {
    const fromOriginal = upcomingQueueEntries.value[from]?.originalIndex;
    const toOriginal = upcomingQueueEntries.value[to]?.originalIndex;
    if (fromOriginal !== undefined && toOriginal !== undefined) {
      emit("reorder", fromOriginal, toOriginal);
    }
  }
);

function handleRowClick(id: string) {
  if (!didDrag.value) {
    emit("select", id);
  }
}
</script>

<template>
  <div class="flex-1 overflow-y-auto p-3 space-y-4">
    <div
      v-if="tracks.length === 0 && playNextTracks.length === 0"
      class="h-full border border-dashed border-zinc-800 rounded-xl flex flex-col items-center justify-center text-center p-6"
    >
      <p class="text-sm font-medium text-zinc-400">Queue is empty</p>
      <p class="text-xs text-zinc-500 mt-1">
        Add audio files in the List tab to build your playback queue
      </p>
    </div>

    <template v-else>
      <!-- Now Playing -->
      <div v-if="currentTrack" class="space-y-1">
        <p class="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Now Playing
        </p>

        <div
          @click="emit('select', currentTrack.id)"
          class="flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg bg-zinc-800/90 text-zinc-100 cursor-pointer"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-5 text-xs text-center tabular-nums shrink-0 text-emerald-400">
              <span
                v-if="isPlaying"
                class="inline-block w-2 h-2 rounded-full bg-emerald-400"
              />
              <span v-else>1</span>
            </span>
            <span class="text-sm font-medium truncate">{{ currentTrack.name }}</span>
          </div>
        </div>
      </div>

      <!-- Next in Queue -->
      <div v-if="playNextTracks.length > 0" class="space-y-1">
        <div class="flex items-center justify-between px-2.5 pb-1">
          <span class="text-[11px] font-medium uppercase tracking-wider text-emerald-400">
            Next in Queue
          </span>
          <span class="text-[11px] text-zinc-500 tabular-nums">
            {{ playNextTracks.length }}
          </span>
        </div>

        <ul class="space-y-1 select-none">
          <li
            v-for="(track, index) in playNextTracks"
            :key="`next-${track.id}-${index}`"
            @click="emit('select', track.id)"
            class="group flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-zinc-200 hover:bg-zinc-900 hover:ring-1 hover:ring-zinc-800 transition-colors cursor-pointer"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-5 text-xs text-center tabular-nums shrink-0 text-emerald-400">
                {{ index + 1 }}
              </span>
              <span class="text-sm truncate">{{ track.name }}</span>
            </div>

            <button
              type="button"
              @click.stop="emit('removePlayNext', track.id)"
              title="Remove from Next in Queue"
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
        </ul>
      </div>

      <!-- Next Up -->
      <div v-if="upcomingQueueEntries.length > 0" class="space-y-1">
        <p class="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Next Up
        </p>

        <ul
          ref="queueListRef"
          class="space-y-1 select-none"
          :class="{ 'cursor-grabbing': draggingId }"
        >
          <QueueTrackRow
            v-for="(entry, index) in upcomingQueueEntries"
            :key="entry.track.id"
            :track="entry.track"
            :index="index"
            :is-current="false"
            :is-playing-current="false"
            :is-dragging="draggingId === entry.track.id"
            @pointerdown="onRowPointerDown"
            @select="handleRowClick"
            @remove="emit('remove', $event)"
          />
        </ul>
      </div>
    </template>

    <QueueSummaryBar
      :tracks="tracks"
      :play-next-tracks="playNextTracks"
      :current-track-id="currentTrackId"
      :current-time="currentTime"
      :active-duration="activeDuration"
    />
  </div>
</template>
