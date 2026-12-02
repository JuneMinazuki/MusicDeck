<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MediaPlayer from "./components/MediaPlayer/MediaPlayer.vue";
import TrackList from "./components/TrackList/TrackList.vue";
import SettingsModal from "./components/Setting/SettingsModal.vue";
import { useAudioPlayer } from "./composables/useAudioPlayer";
import { useQueueState } from "./composables/useQueueState";
import { useTrackLibrary } from "./composables/useTrackLibrary";
import type { Track } from "./types";

const {
  tracks,
  customDirectories,
  createDirectory,
  renameDirectory,
  moveTrackToDir,
  reorderTracks,
  moveDirectoryToSlot,
  addGroupedAudio,
  addPaths,
  removeTrackById,
} = useTrackLibrary((firstTrackId) => {
  if (!currentTrackId.value) {
    currentTrackId.value = firstTrackId;
  }
});

const audioRef = ref<HTMLAudioElement | null>(null);
const getNextTrackRef = ref<(() => Track | null) | null>(null);
const consumePlayNextRef = ref<((trackId: string) => void) | null>(null);

const {
  currentTrackId,
  isPlaying,
  currentTime,
  duration,
  volume,
  isRandom,
  repeatMode,
  currentTrack,
  hasPrev,
  hasNext,
  nextTrack,
  selectTrack,
  togglePlay,
  playPrev,
  playNext,
  handleTrackRemoved,
  seek,
  onTimeUpdate,
  onLoadedMetadata,
  onEnded,
} = useAudioPlayer(tracks, audioRef, {
  getNextTrack: () => getNextTrackRef.value?.() ?? null,
  consumePlayNextTrack: (trackId) => consumePlayNextRef.value?.(trackId),
});

function removeTrack(id: string) {
  const result = removeTrackById(id);
  if (result) {
    handleTrackRemoved(id, result.idx);
  }
}

const defaultOrderedTracks = computed<Track[]>(() => {
  const dirOrder = new Map<string, number>();

  for (const d of customDirectories.value) {
    if (typeof d.order === "number") dirOrder.set(d.path, d.order);
  }
  for (const t of tracks.value) {
    if (t.dirPath && typeof t.order === "number") {
      dirOrder.set(
        t.dirPath,
        Math.min(dirOrder.get(t.dirPath) ?? t.order, t.order)
      );
    }
  }

  return [...tracks.value].sort(
    (a, b) =>
      (a.dirPath ? dirOrder.get(a.dirPath) ?? a.order ?? 0 : a.order ?? 0) -
      (b.dirPath ? dirOrder.get(b.dirPath) ?? b.order ?? 0 : b.order ?? 0)
  );
});

const {
  queueTracks,
  playNextTracks,
  isQueueCustomized,
  nextTrack: queueNextTrack,
  enqueuePlayNext,
  removePlayNext,
  consumePlayNextTrack,
  removeFromQueue,
  resetQueueToList,
  reorderQueue,
  applyRandomQueue,
  ensureTrackInQueue,
} = useQueueState(
  tracks,
  defaultOrderedTracks,
  currentTrackId,
  nextTrack,
  repeatMode
);

function handleSelectTrack(id: string) {
  ensureTrackInQueue(id);
  selectTrack(id);
}

getNextTrackRef.value = () => queueNextTrack.value;
consumePlayNextRef.value = consumePlayNextTrack;

watch(isRandom, (enabled) => {
  applyRandomQueue(enabled, currentTrackId.value);
});

const settingsOpen = ref(false);
</script>

<template>
  <main class="h-screen w-screen flex overflow-hidden bg-zinc-950 text-zinc-100">
    <MediaPlayer
      :track="currentTrack"
      :next-track="queueNextTrack ?? nextTrack"
      :is-playing="isPlaying"
      :current-time="currentTime"
      :duration="duration"
      :volume="volume"
      :has-prev="hasPrev"
      :has-next="hasNext"
      :is-random="isRandom"
      :repeat-mode="repeatMode"
      @toggle-play="togglePlay"
      @prev="playPrev"
      @next="playNext"
      @seek="seek"
      @update:volume="volume = $event"
      @update:is-random="isRandom = $event"
      @update:repeat-mode="repeatMode = $event"
      @open-settings="settingsOpen = true"
    />

    <TrackList
      :tracks="tracks"
      :custom-directories="customDirectories"
      :queue-tracks="queueTracks"
      :play-next-tracks="playNextTracks"
      :is-queue-customized="isQueueCustomized"
      :current-track-id="currentTrackId"
      :is-playing="isPlaying"
      @play-next="enqueuePlayNext"
      @remove-play-next="removePlayNext"
      @add-paths="addPaths"
      @add-grouped="addGroupedAudio"
      @create-directory="createDirectory"
      @rename-directory="renameDirectory"
      @move-to-dir="moveTrackToDir"
      @select="handleSelectTrack"
      @remove="removeTrack"
      @reorder="reorderTracks"
      @move-directory-to-slot="moveDirectoryToSlot"
      @remove-from-queue="removeFromQueue"
      @reorder-queue="reorderQueue"
      @reset-queue="resetQueueToList"
    />

    <SettingsModal
      :open="settingsOpen"
      @close="settingsOpen = false"
    />

    <audio
      ref="audioRef"
      :src="currentTrack?.url"
      preload="auto"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMetadata"
      @ended="onEnded"
    />
  </main>
</template>
