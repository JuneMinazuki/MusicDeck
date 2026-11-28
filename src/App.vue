<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { convertFileSrc } from "@tauri-apps/api/core";
import MediaPlayer from "./components/MediaPlayer.vue";
import TrackList from "./components/TrackList.vue";
import type { CustomDirectory, Track } from "./types";
import {
  collectGroupedAudio,
  isAudioPath,
  stripExtension,
  type GroupedAudioInput,
} from "./utils/audio";

interface DraftTrack {
  name: string;
  url: string;
  dirPath?: string;
  dirName?: string;
}

const tracks = ref<Track[]>([]);
const customDirectories = ref<CustomDirectory[]>([]);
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

const nextTrack = computed(() =>
  hasNext.value ? tracks.value[currentIndex.value + 1] : null
);

function getNextOrder(): number {
  const trackMax = tracks.value.reduce(
    (max, t) => (typeof t.order === "number" && t.order > max ? t.order : max),
    -1
  );
  const dirMax = customDirectories.value.reduce(
    (max, d) => (typeof d.order === "number" && d.order > max ? d.order : max),
    -1
  );
  return Math.max(trackMax, dirMax) + 1;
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

function appendTracks(items: DraftTrack[]) {
  if (items.length === 0) return;

  const newTracks: Track[] = items.map(({ name, url, dirPath, dirName }) => {
    const track: Track = {
      id: crypto.randomUUID(),
      name,
      url,
      duration: 0,
      dirPath,
      dirName,
      order: getNextOrder(),
    };
    loadTrackDuration(track);
    return track;
  });

  tracks.value.push(...newTracks);

  if (!currentTrackId.value) {
    currentTrackId.value = newTracks[0].id;
  }
}

function createDirectory(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return;

  const id = crypto.randomUUID();
  const virtualPath = `virtual://${id}/${encodeURIComponent(trimmed)}`;

  customDirectories.value.push({
    id,
    name: trimmed,
    path: virtualPath,
    order: getNextOrder(),
  });
}

function renameDirectory(dirPath: string, newName: string) {
  const trimmed = newName.trim();
  if (!trimmed) return;

  const customDir = customDirectories.value.find((d) => d.path === dirPath);
  if (customDir) {
    customDir.name = trimmed;
  }

  for (const track of tracks.value) {
    if (track.dirPath === dirPath) {
      track.dirName = trimmed;
    }
  }
}

function moveTrackToDir(trackId: string, dirPath?: string, dirName?: string) {
  const track = tracks.value.find((t) => t.id === trackId);
  if (!track) return;

  track.dirPath = dirPath;
  track.dirName = dirName;
}

function reorderTracks(fromIndex: number, toIndex: number) {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= tracks.value.length ||
    toIndex >= tracks.value.length
  ) {
    return;
  }

  const [moved] = tracks.value.splice(fromIndex, 1);
  tracks.value.splice(toIndex, 0, moved);
}

function moveDirectoryToSlot(
  dirPath: string,
  targetItemId: string,
  targetKind: "track" | "directory",
  placeAfter: boolean
) {
  if (!dirPath || dirPath === targetItemId) return;

  interface VisualEntry {
    kind: "track" | "directory";
    id: string;
    order: number;
  }

  const dirMap = new Map<string, VisualEntry>();
  const entries: VisualEntry[] = [];

  for (const d of customDirectories.value) {
    const entry: VisualEntry = {
      kind: "directory",
      id: d.path,
      order: d.order ?? getNextOrder(),
    };
    dirMap.set(d.path, entry);
    entries.push(entry);
  }

  for (const t of tracks.value) {
    if (!t.dirPath) {
      entries.push({
        kind: "track",
        id: t.id,
        order: t.order ?? getNextOrder(),
      });
    } else if (!dirMap.has(t.dirPath)) {
      const entry: VisualEntry = {
        kind: "directory",
        id: t.dirPath,
        order: t.order ?? getNextOrder(),
      };
      dirMap.set(t.dirPath, entry);
      entries.push(entry);
    }
  }

  entries.sort((a, b) => a.order - b.order);

  const movingIdx = entries.findIndex((e) => e.kind === "directory" && e.id === dirPath);
  const targetIdx = entries.findIndex((e) => e.kind === targetKind && e.id === targetItemId);
  if (movingIdx === -1 || targetIdx === -1 || movingIdx === targetIdx) return;

  const [movingEntry] = entries.splice(movingIdx, 1);
  const adjustedTargetIdx = entries.findIndex(
    (e) => e.kind === targetKind && e.id === targetItemId
  );
  const insertAt = placeAfter ? adjustedTargetIdx + 1 : adjustedTargetIdx;
  entries.splice(insertAt, 0, movingEntry);

  const orderById = new Map<string, number>();
  entries.forEach((entry, idx) => {
    orderById.set(`${entry.kind}:${entry.id}`, idx);
  });

  for (const d of customDirectories.value) {
    const nextOrder = orderById.get(`directory:${d.path}`);
    if (nextOrder !== undefined) d.order = nextOrder;
  }

  for (const t of tracks.value) {
    if (!t.dirPath) {
      const nextOrder = orderById.get(`track:${t.id}`);
      if (nextOrder !== undefined) t.order = nextOrder;
    } else {
      const dirOrder = orderById.get(`directory:${t.dirPath}`);
      if (dirOrder !== undefined) t.order = dirOrder;
    }
  }
}

function addGroupedAudio(items: GroupedAudioInput[]) {
  const validItems = items.filter((item) => isAudioPath(item.filePath));
  appendTracks(
    validItems.map(({ filePath, dirPath, dirName }) => {
      const filename = filePath.split(/[/\\]/).pop() ?? filePath;
      return {
        name: stripExtension(filename),
        url: convertFileSrc(filePath),
        dirPath,
        dirName,
      };
    })
  );
}

async function addPaths(paths: string[]) {
  const grouped = await collectGroupedAudio(paths);
  addGroupedAudio(grouped);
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
  if (removed.url.startsWith("blob:")) {
    URL.revokeObjectURL(removed.url);
  }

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
    if (track.url.startsWith("blob:")) {
      URL.revokeObjectURL(track.url);
    }
  }
});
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
