<script setup lang="ts">
import { ref } from "vue";
import TrackList from "../TrackList/TrackList.vue";
import QueueTab from "../QueueTab/QueueTab.vue";
import type { CustomDirectory, RepeatMode, Track } from "../../types.ts";
import type { GroupedAudioInput } from "../../utils/audio.ts";

defineProps<{
  tracks: Track[];
  customDirectories: CustomDirectory[];
  queueTracks: Track[];
  playNextTracks: Track[];
  isQueueCustomized: boolean;
  currentTrackId: string | null;
  currentTime?: number;
  duration?: number;
  isPlaying: boolean;
  repeatMode?: RepeatMode;
}>();

const emit = defineEmits<{
  addPaths: [paths: string[]];
  addGrouped: [items: GroupedAudioInput[]];
  createDirectory: [name: string];
  renameDirectory: [dirPath: string, newName: string];
  deleteDirectory: [dirPath: string];
  moveToDir: [trackId: string, dirPath?: string, dirName?: string];
  select: [id: string];
  remove: [id: string];
  reorder: [fromIndex: number, toIndex: number];
  moveDirectoryToSlot: [
    dirPath: string,
    targetItemId: string,
    targetKind: "track" | "directory",
    placeAfter: boolean
  ];
  removeFromQueue: [id: string];
  removePlayNext: [id: string];
  reorderQueue: [fromIndex: number, toIndex: number];
  resetQueue: [];
  playNext: [trackId: string];
  importMdeck: [];
  importMdeckFile: [filePath: string];
  exportMdeck: [];
}>();

const activeTab = ref<"list" | "queue">("list");
</script>

<template>
  <section class="flex-1 flex flex-col min-w-0 bg-zinc-950 relative">
    <div class="flex items-stretch border-b border-zinc-800/60 shrink-0">
      <button
        type="button"
        @click="activeTab = 'list'"
        class="flex-1 py-3 text-xs font-medium text-center border-b-2 -mb-px transition cursor-pointer"
        :class="
          activeTab === 'list'
            ? 'border-zinc-100 text-zinc-100 bg-zinc-900/40'
            : 'border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20'
        "
      >
        List
      </button>
      <button
        type="button"
        @click="activeTab = 'queue'"
        class="flex-1 py-3 text-xs font-medium text-center border-b-2 -mb-px transition cursor-pointer"
        :class="
          activeTab === 'queue'
            ? 'border-zinc-100 text-zinc-100 bg-zinc-900/40'
            : 'border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20'
        "
      >
        Queue
      </button>
    </div>

    <TrackList
      v-show="activeTab === 'list'"
      :is-active="activeTab === 'list'"
      :tracks="tracks"
      :custom-directories="customDirectories"
      :current-track-id="currentTrackId"
      :current-time="currentTime"
      :duration="duration"
      :is-playing="isPlaying"
      @play-next="emit('playNext', $event)"
      @add-paths="emit('addPaths', $event)"
      @add-grouped="emit('addGrouped', $event)"
      @create-directory="emit('createDirectory', $event)"
      @rename-directory="
        (dirPath, newName) => emit('renameDirectory', dirPath, newName)
      "
      @delete-directory="emit('deleteDirectory', $event)"
      @move-to-dir="
        (trackId, dirPath, dirName) =>
          emit('moveToDir', trackId, dirPath, dirName)
      "
      @select="emit('select', $event)"
      @remove="emit('remove', $event)"
      @reorder="(from, to) => emit('reorder', from, to)"
      @move-directory-to-slot="
        (dirPath, targetItemId, targetKind, placeAfter) =>
          emit(
            'moveDirectoryToSlot',
            dirPath,
            targetItemId,
            targetKind,
            placeAfter
          )
      "
      @import-mdeck="emit('importMdeck')"
      @import-mdeck-file="emit('importMdeckFile', $event)"
      @export-mdeck="emit('exportMdeck')"
    />

    <div
      v-show="activeTab === 'queue'"
      class="flex-1 flex flex-col min-h-0"
    >
      <header class="border-b border-zinc-800/80 shrink-0">
        <div class="flex items-center justify-between min-h-[52px] px-6 py-3">
          <p class="text-xs text-zinc-500 tabular-nums">
            {{
              `${queueTracks.length} ${
                queueTracks.length === 1 ? "audio file" : "audio files"
              } in queue`
            }}
          </p>

          <button
            v-if="isQueueCustomized"
            type="button"
            @click="emit('resetQueue')"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition cursor-pointer"
          >
            Sync to list
          </button>
        </div>
      </header>

      <QueueTab
        :tracks="queueTracks"
        :play-next-tracks="playNextTracks"
        :current-track-id="currentTrackId"
        :current-time="currentTime"
        :active-duration="duration"
        :is-playing="isPlaying"
        :repeat-mode="repeatMode"
        @select="emit('select', $event)"
        @remove="emit('removeFromQueue', $event)"
        @remove-play-next="emit('removePlayNext', $event)"
        @reorder="(from, to) => emit('reorderQueue', from, to)"
      />
    </div>
  </section>
</template>
