<script setup lang="ts">
import { computed } from "vue";
import type { Track } from "../../types";

const props = defineProps<{
  tracks: Track[];
  playNextTracks?: Track[];
  currentTrackId: string | null;
  currentTime?: number;
  activeDuration?: number;
}>();

const playNextList = computed(() => props.playNextTracks ?? []);

const currentTrack = computed(() =>
  props.tracks.find((t) => t.id === props.currentTrackId) ?? null
);

const upcomingQueueTracks = computed(() => {
  const playNextIds = new Set(playNextList.value.map((t) => t.id));
  const currentIdx = props.tracks.findIndex(
    (t) => t.id === props.currentTrackId
  );

  const afterCurrent =
    currentIdx >= 0 ? props.tracks.slice(currentIdx + 1) : props.tracks;

  return afterCurrent.filter(
    (t) => t.id !== props.currentTrackId && !playNextIds.has(t.id)
  );
});

const remainingTrackCount = computed(() => {
  const activeCount = currentTrack.value ? 1 : 0;
  return (
    activeCount + playNextList.value.length + upcomingQueueTracks.value.length
  );
});

const remainingSeconds = computed(() => {
  let total = 0;

  if (currentTrack.value) {
    const liveDur =
      props.activeDuration &&
      Number.isFinite(props.activeDuration) &&
      props.activeDuration > 0
        ? props.activeDuration
        : 0;
    const trackDur = currentTrack.value.duration || 0;
    const duration = liveDur > 0 ? liveDur : trackDur;

    const elapsed = Math.min(Math.max(props.currentTime ?? 0, 0), duration);
    total += Math.max(0, duration - elapsed);
  }

  for (const track of playNextList.value) {
    total += track.duration || 0;
  }

  for (const track of upcomingQueueTracks.value) {
    total += track.duration || 0;
  }

  return total;
});

function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  }
  return `${seconds}s`;
}
</script>

<template>
  <div
    v-if="remainingTrackCount > 0"
    class="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 border-t border-zinc-800/90 bg-zinc-950/80 text-xs text-zinc-400 tabular-nums"
  >
    <span>
      {{ remainingTrackCount }}
      {{ remainingTrackCount === 1 ? "track" : "tracks" }} left
    </span>
    <span class="font-medium text-zinc-300">
      {{ formatDuration(remainingSeconds) }} remaining
    </span>
  </div>
</template>
