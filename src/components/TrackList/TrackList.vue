<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, toRef } from "vue";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import TrackListContextMenu from "./TrackListContextMenu.vue";
import TrackListHeader from "./TrackListHeader.vue";
import TrackRow from "./TrackRow.vue";
import QueueTab from "../QueueTab/QueueTab.vue";
import { useTrackListDragDrop } from "../../composables/useTrackListDragDrop.ts";
import { useTrackListEntries } from "../../composables/useTrackListEntries.ts";
import type { CustomDirectory, RepeatMode, Track } from "../../types.ts";
import type { TargetDirectory } from "../../types/trackList.ts";
import {
  AUDIO_EXTENSIONS,
  collectGroupedAudio,
  type GroupedAudioInput,
} from "../../utils/audio.ts";

const props = defineProps<{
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
const isDragging = ref(false);
const isScanning = ref(false);
const menuOpen = ref(false);
const headerRef = ref<InstanceType<typeof TrackListHeader> | null>(null);
const contextMenuComponentRef = ref<InstanceType<typeof TrackListContextMenu> | null>(
  null
);
const collapsedDirs = ref<Record<string, boolean>>({});
let unlistenDragDrop: (() => void) | null = null;

const contextMenu = ref<{
  open: boolean;
  x: number;
  y: number;
  targetDir: TargetDirectory | null;
}>({
  open: false,
  x: 0,
  y: 0,
  targetDir: null,
});

const isCreatingDir = ref(false);
const newDirName = ref("");
const newDirInputRef = ref<HTMLInputElement | null>(null);

const renamingDirPath = ref<string | null>(null);
const renameDirValue = ref("");
const renameDirInputRef = ref<HTMLInputElement | null>(null);

const listRef = ref<HTMLElement | null>(null);
const tracksRef = toRef(props, "tracks");
const customDirsRef = toRef(props, "customDirectories");

const { numberedEntries } = useTrackListEntries(tracksRef, customDirsRef);

const {
  draggingTrackId,
  draggingDirPath,
  hoverTargetId,
  hoverDirPath,
  dirDropSlot,
  didDrag,
  onDirPointerDown,
  onRowPointerDown,
} = useTrackListDragDrop(listRef, tracksRef, collapsedDirs, renamingDirPath, {
  onReorder: (from, to) => emit("reorder", from, to),
  onMoveToDir: (id, dirPath, dirName) => emit("moveToDir", id, dirPath, dirName),
  onMoveDirectoryToSlot: (dirPath, targetId, targetKind, placeAfter) =>
    emit("moveDirectoryToSlot", dirPath, targetId, targetKind, placeAfter),
});

function openContextMenu(event: MouseEvent, targetDir: TargetDirectory | null = null) {
  if (activeTab.value !== "list") return;
  event.preventDefault();
  menuOpen.value = false;
  contextMenu.value = {
    open: true,
    x: event.clientX,
    y: event.clientY,
    targetDir,
  };
}

function closeContextMenu() {
  contextMenu.value.open = false;
}

async function startNewDirectory() {
  closeContextMenu();
  cancelRenameDirectory();
  newDirName.value = "";
  isCreatingDir.value = true;
  await nextTick();
  newDirInputRef.value?.focus();
}

function confirmNewDirectory() {
  const trimmed = newDirName.value.trim();
  if (trimmed) {
    emit("createDirectory", trimmed);
  }
  isCreatingDir.value = false;
  newDirName.value = "";
}

function cancelNewDirectory() {
  isCreatingDir.value = false;
  newDirName.value = "";
}

async function startRenameDirectory(dir: TargetDirectory) {
  closeContextMenu();
  cancelNewDirectory();
  renamingDirPath.value = dir.dirPath;
  renameDirValue.value = dir.dirName;
  if (collapsedDirs.value[dir.dirPath]) {
    collapsedDirs.value[dir.dirPath] = false;
  }
  await nextTick();
  renameDirInputRef.value?.focus();
  renameDirInputRef.value?.select();
}

function confirmRenameDirectory() {
  const targetPath = renamingDirPath.value;
  const trimmed = renameDirValue.value.trim();
  if (targetPath && trimmed) {
    emit("renameDirectory", targetPath, trimmed);
  }
  renamingDirPath.value = null;
  renameDirValue.value = "";
}

function cancelRenameDirectory() {
  renamingDirPath.value = null;
  renameDirValue.value = "";
}

function toggleDir(dirPath: string) {
  if (didDrag.value || renamingDirPath.value === dirPath) return;
  collapsedDirs.value[dirPath] = !collapsedDirs.value[dirPath];
}

function handleRowClick(id: string) {
  if (didDrag.value) return;
  emit("select", id);
}

async function handleIncomingPaths(rawPaths: string[]) {
  const mdeckPaths = rawPaths.filter((p) => p.toLowerCase().endsWith(".mdeck"));
  const otherPaths = rawPaths.filter((p) => !p.toLowerCase().endsWith(".mdeck"));

  if (otherPaths.length > 0) {
    isScanning.value = true;
    try {
      const grouped = await collectGroupedAudio(otherPaths);
      if (grouped.length > 0) {
        emit("addGrouped", grouped);
      }
    } finally {
      isScanning.value = false;
    }
  }

  for (const mdeckPath of mdeckPaths) {
    emit("importMdeckFile", mdeckPath);
  }
}

async function openFilePicker() {
  menuOpen.value = false;
  const selected = await open({
    multiple: true,
    filters: [
      {
        name: "Audio & MusicDeck",
        extensions: [...AUDIO_EXTENSIONS, "mdeck"],
      },
    ],
  });
  if (selected) {
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length > 0) {
      await handleIncomingPaths(paths);
    }
  }
}

async function openFolderPicker() {
  menuOpen.value = false;
  const selected = await open({ directory: true, multiple: true });
  if (selected) {
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length > 0) {
      await handleIncomingPaths(paths);
    }
  }
}


const trackMenuRef = ref<HTMLElement | null>(null);

const trackContextMenu = ref<{
  open: boolean;
  x: number;
  y: number;
  trackId: string | null;
}>({
  open: false,
  x: 0,
  y: 0,
  trackId: null,
});

function openTrackContextMenu(event: MouseEvent, trackId: string) {
  if (activeTab.value !== "list") return;
  closeContextMenu();
  menuOpen.value = false;
  trackContextMenu.value = {
    open: true,
    x: event.clientX,
    y: event.clientY,
    trackId,
  };
}

function closeTrackContextMenu() {
  trackContextMenu.value.open = false;
  trackContextMenu.value.trackId = null;
}

function handlePlayNextFromMenu() {
  if (trackContextMenu.value.trackId) {
    emit("playNext", trackContextMenu.value.trackId);
  }
  closeTrackContextMenu();
}

function onDocumentClick(event: MouseEvent) {
  const menuEl = headerRef.value?.menuRef;
  if (menuEl && !menuEl.contains(event.target as Node)) {
    menuOpen.value = false;
  }
  const ctxEl = contextMenuComponentRef.value?.menuRef;
  if (ctxEl && !ctxEl.contains(event.target as Node)) {
    closeContextMenu();
  }
  if (trackMenuRef.value && !trackMenuRef.value.contains(event.target as Node)) {
    closeTrackContextMenu();
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    closeContextMenu();
    closeTrackContextMenu();
    if (isCreatingDir.value) cancelNewDirectory();
    if (renamingDirPath.value) cancelRenameDirectory();
  }
}

onMounted(async () => {
  document.addEventListener("click", onDocumentClick);
  document.addEventListener("keydown", onKeyDown);

  const webview = getCurrentWebview();
  unlistenDragDrop = await webview.onDragDropEvent(async (event) => {
    if (event.payload.type === "over") {
      isDragging.value = true;
    } else if (event.payload.type === "leave") {
      isDragging.value = false;
    } else if (event.payload.type === "drop") {
      isDragging.value = false;
      await handleIncomingPaths(event.payload.paths);
    }
  });
});

onUnmounted(() => {
  document.removeEventListener("click", onDocumentClick);
  document.removeEventListener("keydown", onKeyDown);
  unlistenDragDrop?.();
});
</script>

<template>
  <section
    @contextmenu="openContextMenu($event, null)"
    class="flex-1 flex flex-col min-w-0 bg-zinc-950 relative"
  >
    <TrackListHeader
      ref="headerRef"
      v-model:active-tab="activeTab"
      :is-scanning="isScanning"
      :dragging-dir-path="draggingDirPath"
      :dragging-track-id="draggingTrackId"
      :hover-dir-path="hoverDirPath"
      :track-count="tracks.length"
      :queue-count="queueTracks.length"
      :is-queue-customized="isQueueCustomized"
      v-model:menu-open="menuOpen"
      @add-files="openFilePicker"
      @add-folder="openFolderPicker"
      @reset-queue="emit('resetQueue')"
    />

    <template v-if="activeTab === 'list'">
      <!-- Inline New Directory Input -->
      <div v-if="isCreatingDir" class="px-3 pt-3">
        <div
          class="flex items-center gap-2 px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900"
        >
          <svg
            class="w-4 h-4 text-zinc-400 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"
            />
          </svg>
          <input
            ref="newDirInputRef"
            v-model="newDirName"
            type="text"
            placeholder="Directory name..."
            @keydown.enter.prevent="confirmNewDirectory"
            @keydown.esc.prevent="cancelNewDirectory"
            class="flex-1 bg-transparent text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            @click="confirmNewDirectory"
            class="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-zinc-100 transition cursor-pointer"
          >
            Create
          </button>
          <button
            type="button"
            @click="cancelNewDirectory"
            class="px-2 py-1 rounded hover:bg-zinc-800 text-[11px] text-zinc-400 transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>

      <!-- Track List or Empty State -->
      <div class="flex-1 overflow-y-auto p-3">
        <div
          v-if="numberedEntries.length === 0"
          @click="openFilePicker"
          class="h-full border border-dashed border-zinc-800 hover:border-zinc-700 rounded-xl flex flex-col items-center justify-center text-center p-6 cursor-pointer transition"
        >
          <svg
            class="w-10 h-10 text-zinc-600 mb-3"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <p class="text-sm font-medium text-zinc-300">
            Drop audio files or folders here
          </p>
          <p class="text-xs text-zinc-500 mt-1">
            or click to browse files, or right-click to create a directory
          </p>
        </div>

        <ul
          ref="listRef"
          v-else
          class="space-y-1 select-none"
          :class="{ 'cursor-grabbing': draggingTrackId || draggingDirPath }"
        >
          <template
            v-for="entry in numberedEntries"
            :key="entry.kind === 'directory' ? entry.dirPath : entry.track.id"
          >
            <li
              v-if="entry.kind === 'directory'"
              :data-dir-path="entry.dirPath"
              :data-dir-name="entry.dirName"
              class="pb-2 mb-1 border-b border-zinc-800/80 transition-colors"
              :class="[
                draggingDirPath === entry.dirPath
                  ? 'opacity-70 bg-zinc-900/40 rounded-md'
                  : hoverDirPath === entry.dirPath
                  ? 'border-b-emerald-400/70'
                  : '',
                dirDropSlot?.targetKind === 'directory' &&
                dirDropSlot.targetId === entry.dirPath &&
                !dirDropSlot.placeAfter
                  ? 'border-t-2 border-t-emerald-400 pt-1'
                  : '',
                dirDropSlot?.targetKind === 'directory' &&
                dirDropSlot.targetId === entry.dirPath &&
                dirDropSlot.placeAfter
                  ? 'border-b-2 border-b-emerald-400'
                  : '',
              ]"
            >
              <div
                @pointerdown="onDirPointerDown($event, entry.dirPath)"
                @contextmenu.stop.prevent="
                  openContextMenu($event, { dirPath: entry.dirPath, dirName: entry.dirName })
                "
                class="group/dir w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md hover:bg-zinc-900/60 transition"
                :class="[
                  draggingDirPath === entry.dirPath
                    ? 'cursor-grabbing bg-zinc-900/80'
                    : 'cursor-grab',
                  hoverDirPath === entry.dirPath ? 'bg-zinc-900 text-emerald-300' : '',
                ]"
              >
                <template v-if="renamingDirPath === entry.dirPath">
                  <input
                    ref="renameDirInputRef"
                    v-model="renameDirValue"
                    type="text"
                    @click.stop
                    @pointerdown.stop
                    @keydown.enter.prevent="confirmRenameDirectory"
                    @keydown.esc.prevent="cancelRenameDirectory"
                    @blur="confirmRenameDirectory"
                    class="flex-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-100 focus:outline-none"
                  />
                </template>

                <button
                  v-else
                  type="button"
                  @click="toggleDir(entry.dirPath)"
                  :aria-expanded="!collapsedDirs[entry.dirPath]"
                  class="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer min-w-0"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <svg
                      class="w-3.5 h-3.5 shrink-0 transition-opacity duration-150"
                      :class="
                        draggingDirPath === entry.dirPath
                          ? 'opacity-100 text-emerald-400'
                          : 'opacity-0 group-hover/dir:opacity-100 text-zinc-500 group-hover/dir:text-zinc-300'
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

                    <svg
                      class="w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform"
                      :class="{ '-rotate-90': collapsedDirs[entry.dirPath] }"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                    <span
                      class="text-xs font-medium text-zinc-200 truncate"
                      :title="entry.dirPath"
                    >
                      {{ entry.dirName }}
                    </span>
                  </div>
                  <span class="text-[11px] text-zinc-500 tabular-nums shrink-0">
                    {{ entry.items.length }}
                  </span>
                </button>
              </div>

              <ul v-show="!collapsedDirs[entry.dirPath]" class="mt-0.5 pl-6 space-y-0.5">
                <TrackRow
                  v-for="item in entry.items"
                  :key="item.track.id"
                  :track="item.track"
                  :display-number="item.displayNumber"
                  :queue-index="item.queueIndex"
                  :current-track-id="currentTrackId"
                  :is-playing="isPlaying"
                  :dragging-track-id="draggingTrackId"
                  :hover-target-id="hoverTargetId"
                  in-directory
                  @pointerdown="onRowPointerDown"
                  @click="handleRowClick"
                  @remove="emit('remove', $event)"
                  @contextmenu="openTrackContextMenu"
                />
              </ul>
            </li>

            <TrackRow
              v-else
              :track="entry.track"
              :display-number="entry.displayNumber"
              :queue-index="entry.queueIndex"
              :current-track-id="currentTrackId"
              :is-playing="isPlaying"
              :dragging-track-id="draggingTrackId"
              :hover-target-id="hoverTargetId"
              :dir-drop-slot="dirDropSlot"
              @pointerdown="onRowPointerDown"
              @click="handleRowClick"
              @remove="emit('remove', $event)"
              @contextmenu="openTrackContextMenu"
            />
          </template>
        </ul>
      </div>
    </template>

    <QueueTab
      v-else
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

    <TrackListContextMenu
      ref="contextMenuComponentRef"
      :open="contextMenu.open"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :target-dir="contextMenu.targetDir"
      @rename-directory="startRenameDirectory"
      @new-directory="startNewDirectory"
      @import-mdeck="
        closeContextMenu();
        emit('importMdeck');
      "
      @export-mdeck="
        closeContextMenu();
        emit('exportMdeck');
      "
    />

    <!-- Drag Overlay -->
    <div
      v-if="isDragging"
      class="absolute inset-0 bg-zinc-950/80 border-2 border-dashed border-zinc-500 rounded-lg m-2 flex items-center justify-center pointer-events-none"
    >
      <p class="text-sm font-medium text-zinc-200">
        Drop audio files or folders to add
      </p>
    </div>

    <!-- Track Context Menu -->
    <div
      v-if="trackContextMenu.open && trackContextMenu.trackId"
      ref="trackMenuRef"
      :style="{ top: `${trackContextMenu.y}px`, left: `${trackContextMenu.x}px` }"
      class="fixed w-40 rounded-lg border border-zinc-800 bg-zinc-900 shadow-lg py-1 z-50"
      @click.stop
    >
      <button
        type="button"
        @click="handlePlayNextFromMenu"
        class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
      >
        Play Next
      </button>
    </div>
  </section>
</template>
