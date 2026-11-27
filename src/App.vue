<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
  import { convertFileSrc } from "@tauri-apps/api/core";
  import MediaPlayer from "./components/MediaPlayer.vue";
  import TrackList from "./components/TrackList.vue";
  import type { Track } from "./types";

  const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm|wma)$/i;

  const tracks = ref<Track[]>([]);
  const currentTrackId = ref<string | null>(null);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.8);

  const audioRef = ref<HTMLAudioElement | null>(null);

  const currentIndex = computed(() =>
    tracks.value.findIndex((t) => t.id === currentTrackId.value)
  );

  const currentTrack = computed(() =>
    currentIndex.value >= 0 ? tracks.value[currentIndex.value] : null
  );

  const hasPrev = computed(() => currentIndex.value > 0);
  const hasNext = computed(
    () => currentIndex.value >= 0 && currentIndex.value < tracks.value.length - 1
  );

  function isAudioFile(file: File): boolean {
    return file.type.startsWith("audio/") || AUDIO_EXTENSIONS.test(file.name);
  }

  function stripExtension(filename: string): string {
    return filename.replace(/\.[^/.]+$/, "");
  }

  function loadTrackDuration(track: Track) {
    const probe = new Audio();
    probe.preload = "metadata";
    probe.src = track.url;
    probe.addEventListener(
      "loadedmetadata",
      () => {
        if (Number.isFinite(probe.duration)) {
          track.duration = probe.duration;
        }
        probe.src = "";
      },
      { once: true }
    );
  }

  function addFiles(fileList: FileList | File[]) {
    const validFiles = Array.from(fileList).filter(isAudioFile);
    if (validFiles.length === 0) return;

    const newTracks: Track[] = validFiles.map((file) => {
      const track: Track = {
        id: crypto.randomUUID(),
        name: stripExtension(file.name),
        url: URL.createObjectURL(file),
        duration: 0,
      };
      loadTrackDuration(track);
      return track;
    });

    tracks.value.push(...newTracks);

    if (!currentTrackId.value) {
      currentTrackId.value = newTracks[0].id;
    }
  }

  function addPaths(paths: string[]) {
    const validPaths = paths.filter((p) => AUDIO_EXTENSIONS.test(p));
    if (validPaths.length === 0) return;

    const newTracks: Track[] = validPaths.map((filePath) => {
      const filename = filePath.split(/[/\\]/).pop() ?? filePath;
      const track: Track = {
        id: crypto.randomUUID(),
        name: stripExtension(filename),
        url: convertFileSrc(filePath),
        duration: 0,
      };
      loadTrackDuration(track);
      return track;
    });

    tracks.value.push(...newTracks);

    if (!currentTrackId.value) {
      currentTrackId.value = newTracks[0].id;
    }
  }

  async function playCurrentTrack() {
    await nextTick();
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;
    audio.volume = volume.value;
    try {
      await audio.play();
      isPlaying.value = true;
    } catch {
      isPlaying.value = false;
    }
  }

  function selectTrack(id: string) {
    if (currentTrackId.value === id) {
      togglePlay();
      return;
    }
    currentTrackId.value = id;
    currentTime.value = 0;
    playCurrentTrack();
  }

  function togglePlay() {
    const audio = audioRef.value;
    if (!audio || !currentTrack.value) return;
    if (isPlaying.value) {
      audio.pause();
      isPlaying.value = false;
    } else {
      playCurrentTrack();
    }
  }

  function playPrev() {
    if (!hasPrev.value) return;
    currentTrackId.value = tracks.value[currentIndex.value - 1].id;
    currentTime.value = 0;
    playCurrentTrack();
  }

  function playNext() {
    if (!hasNext.value) return;
    currentTrackId.value = tracks.value[currentIndex.value + 1].id;
    currentTime.value = 0;
    playCurrentTrack();
  }

  function removeTrack(id: string) {
    const idx = tracks.value.findIndex((t) => t.id === id);
    if (idx === -1) return;

    const [removed] = tracks.value.splice(idx, 1);
    URL.revokeObjectURL(removed.url);

    if (currentTrackId.value === id) {
      const wasPlaying = isPlaying.value;
      isPlaying.value = false;
      currentTime.value = 0;
      duration.value = 0;

      if (tracks.value.length === 0) {
        currentTrackId.value = null;
      } else {
        const nextIdx = Math.min(idx, tracks.value.length - 1);
        currentTrackId.value = tracks.value[nextIdx].id;
        if (wasPlaying) {
          playCurrentTrack();
        }
      }
    }
  }

  function seek(time: number) {
    const audio = audioRef.value;
    if (!audio) return;
    audio.currentTime = time;
    currentTime.value = time;
  }

  function onTimeUpdate() {
    if (audioRef.value) {
      currentTime.value = audioRef.value.currentTime;
    }
  }

  function onLoadedMetadata() {
    if (audioRef.value && Number.isFinite(audioRef.value.duration)) {
      duration.value = audioRef.value.duration;
    }
  }

  function onEnded() {
    if (hasNext.value) {
      playNext();
    } else {
      isPlaying.value = false;
    }
  }

  watch(volume, (val) => {
    if (audioRef.value) {
      audioRef.value.volume = val;
    }
  });

  onBeforeUnmount(() => {
    for (const track of tracks.value) {
      URL.revokeObjectURL(track.url);
    }
  });
</script>

<template>
  <main class="h-screen w-screen flex overflow-hidden bg-zinc-950 text-zinc-100">
    <MediaPlayer
      :track="currentTrack"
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
      :current-track-id="currentTrackId"
      :is-playing="isPlaying"
      @add-files="addFiles"
      @add-paths="addPaths"
      @select="selectTrack"
      @remove="removeTrack"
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
