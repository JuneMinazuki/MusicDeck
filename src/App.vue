<script setup lang="ts">
import { ref } from "vue";
import MediaPlayer from "./components/MediaPlayer.vue";
import TrackList from "./components/TrackList/TrackList.vue";
import { useAudioPlayer } from "./composables/useAudioPlayer";
import { useTrackLibrary } from "./composables/useTrackLibrary";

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

const {
  currentTrackId,
  isPlaying,
  currentTime,
  duration,
  volume,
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
} = useAudioPlayer(tracks, audioRef);

function removeTrack(id: string) {
  const result = removeTrackById(id);
  if (result) {
    handleTrackRemoved(id, result.idx);
  }
}
</script>

<template>
  <main class="h-screen w-screen flex overflow-hidden bg-zinc-950 text-zinc-100">
    <MediaPlayer
      :track="currentTrack"
      :next-track="nextTrack"
      :is-playing="isPlaying"
      :current-time="currentTime"
      :duration="duration"
      :volume="volume"
      :has-prev="hasPrev"
      :has-next="hasNext"
      @toggle-play="togglePlay"
      @prev="playPrev"
      @next="playNext"
      @seek="seek"
      @update:volume="volume = $event"
    />

    <TrackList
      :tracks="tracks"
      :custom-directories="customDirectories"
      :current-track-id="currentTrackId"
      :is-playing="isPlaying"
      @add-paths="addPaths"
      @add-grouped="addGroupedAudio"
      @create-directory="createDirectory"
      @rename-directory="renameDirectory"
      @move-to-dir="moveTrackToDir"
      @select="selectTrack"
      @remove="removeTrack"
      @reorder="reorderTracks"
      @move-directory-to-slot="moveDirectoryToSlot"
    />

    <audio
      ref="audioRef"
      :src="currentTrack?.url"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMetadata"
      @ended="onEnded"
    />
  </main>
</template>
