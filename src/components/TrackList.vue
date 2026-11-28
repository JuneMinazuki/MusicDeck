<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { CustomDirectory, Track } from "../types";
import {
  AUDIO_EXTENSIONS,
  collectGroupedAudio,
  formatTime,
  type GroupedAudioInput,
} from "../utils/audio";

interface TrackEntry {
  kind: "track";
  track: Track;
  queueIndex: number;
  order: number;
}

interface DirectoryEntry {
  kind: "directory";
  dirPath: string;
  dirName: string;
  items: TrackEntry[];
  order: number;
}

type RenderEntry = TrackEntry | DirectoryEntry;

interface NumberedTrackEntry {
  kind: "track";
  track: Track;
  queueIndex: number;
  order: number;
  displayNumber: number;
}

interface NumberedDirectoryEntry {
  kind: "directory";
  dirPath: string;
  dirName: string;
  items: NumberedTrackEntry[];
  order: number;
}

type NumberedRenderEntry = NumberedTrackEntry | NumberedDirectoryEntry;

interface TargetDirectory {
  dirPath: string;
  dirName: string;
}

interface DirDropSlot {
  targetId: string;
  targetKind: "track" | "directory";
  placeAfter: boolean;
}

const props = defineProps<{
  tracks: Track[];
  customDirectories: CustomDirectory[];
  currentTrackId: string | null;
  isPlaying: boolean;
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
}>();

const isDragging = ref(false);
const isScanning = ref(false);
const menuOpen = ref(false);
const menuRef = ref<HTMLElement | null>(null);
const collapsedDirs = ref<Record<string, boolean>>({});
let unlistenDragDrop: (() => void) | null = null;

// --- Right-Click Context Menu, New Directory & Rename State ---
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
const contextMenuRef = ref<HTMLElement | null>(null);

const isCreatingDir = ref(false);
const newDirName = ref("");
const newDirInputRef = ref<HTMLInputElement | null>(null);

const renamingDirPath = ref<string | null>(null);
const renameDirValue = ref("");
const renameDirInputRef = ref<HTMLInputElement | null>(null);

function openContextMenu(event: MouseEvent, targetDir: TargetDirectory | null = null) {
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

// --- Drag & Drop (Tracks + Directories Between Tracks & Directories) State ---
const listRef = ref<HTMLElement | null>(null);
const draggingTrackId = ref<string | null>(null);
const draggingDirPath = ref<string | null>(null);
const hoverTargetId = ref<string | null>(null);
const hoverDirPath = ref<string | null>(null);
const dirDropSlot = ref<DirDropSlot | null>(null);
const didDrag = ref(false);
let dragStartY = 0;

function toggleDir(dirPath: string) {
  if (didDrag.value || renamingDirPath.value === dirPath) return;
  collapsedDirs.value[dirPath] = !collapsedDirs.value[dirPath];
}

const renderEntries = computed<RenderEntry[]>(() => {
  const result: RenderEntry[] = [];
  const dirMap = new Map<string, DirectoryEntry>();
  let fallbackOrder = 0;

  for (const customDir of props.customDirectories) {
    if (!dirMap.has(customDir.path)) {
      const entry: DirectoryEntry = {
        kind: "directory",
        dirPath: customDir.path,
        dirName: customDir.name,
        items: [],
        order: customDir.order ?? fallbackOrder++,
      };
      dirMap.set(customDir.path, entry);
      result.push(entry);
    }
  }

  props.tracks.forEach((track, queueIndex) => {
    const order = track.order ?? fallbackOrder++;
    if (!track.dirPath) {
      result.push({ kind: "track", track, queueIndex, order });
      return;
    }

    let group = dirMap.get(track.dirPath);
    if (!group) {
      group = {
        kind: "directory",
        dirPath: track.dirPath,
        dirName: track.dirName ?? track.dirPath,
        items: [],
        order,
      };
      dirMap.set(track.dirPath, group);
      result.push(group);
    } else if (typeof track.order === "number") {
      group.order = Math.min(group.order, track.order);
    }

    group.items.push({ kind: "track", track, queueIndex, order });
  });

  return result.sort((a, b) => a.order - b.order);
});

const numberedEntries = computed<NumberedRenderEntry[]>(() => {
  let counter = 0;

  return renderEntries.value.map((entry) => {
    if (entry.kind === "track") {
      counter += 1;
      return {
        ...entry,
        displayNumber: counter,
      };
    }

    return {
      ...entry,
      items: entry.items.map((item) => {
        counter += 1;
        return {
          ...item,
          displayNumber: counter,
        };
      }),
    };
  });
});

function findHoveredDirectory(clientX: number, clientY: number): HTMLElement | null {
  if (!listRef.value) return null;
  const dirElements = Array.from(
    listRef.value.querySelectorAll<HTMLElement>("[data-dir-path]")
  );

  for (const dirEl of dirElements) {
    const rect = dirEl.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return dirEl;
    }
  }
  return null;
}

function computeDirDropSlot(clientY: number, movingDirPath: string): DirDropSlot | null {
  if (!listRef.value) return null;

  const topLevelItems = Array.from(
    listRef.value.querySelectorAll<HTMLElement>(":scope > li")
  ).filter((el) => el.dataset.dirPath !== movingDirPath);

  for (const el of topLevelItems) {
    const elDirPath = el.dataset.dirPath;
    const elTrackId = el.dataset.trackId;
    const rect = el.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;

    if (clientY < midY) {
      if (elDirPath) {
        return { targetId: elDirPath, targetKind: "directory", placeAfter: false };
      }
      if (elTrackId) {
        return { targetId: elTrackId, targetKind: "track", placeAfter: false };
      }
    }
  }

  const lastEl = topLevelItems[topLevelItems.length - 1];
  if (!lastEl) return null;

  if (lastEl.dataset.dirPath) {
    return { targetId: lastEl.dataset.dirPath, targetKind: "directory", placeAfter: true };
  }
  if (lastEl.dataset.trackId) {
    return { targetId: lastEl.dataset.trackId, targetKind: "track", placeAfter: true };
  }
  return null;
}

function onDirPointerDown(event: PointerEvent, dirPath: string) {
  if (
    event.button !== 0 ||
    renamingDirPath.value === dirPath ||
    (event.target as HTMLElement).closest("input")
  ) {
    return;
  }

  dragStartY = event.clientY;
  didDrag.value = false;

  const onPointerMove = (moveEvent: PointerEvent) => {
    if (!draggingDirPath.value) {
      if (Math.abs(moveEvent.clientY - dragStartY) < 4) return;
      draggingDirPath.value = dirPath;
      didDrag.value = true;
    }

    dirDropSlot.value = computeDirDropSlot(moveEvent.clientY, dirPath);
  };

  const onPointerUp = (upEvent: PointerEvent) => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);

    const activeDirPath = draggingDirPath.value;
    const slot = activeDirPath ? computeDirDropSlot(upEvent.clientY, activeDirPath) : null;

    if (activeDirPath && slot) {
      emit(
        "moveDirectoryToSlot",
        activeDirPath,
        slot.targetId,
        slot.targetKind,
        slot.placeAfter
      );
    }

    draggingDirPath.value = null;
    dirDropSlot.value = null;

    setTimeout(() => {
      didDrag.value = false;
    }, 0);
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
}

function onRowPointerDown(event: PointerEvent, queueIndex: number) {
  if (event.button !== 0 || (event.target as HTMLElement).closest("button")) {
    return;
  }

  const track = props.tracks[queueIndex];
  if (!track) return;

  dragStartY = event.clientY;
  didDrag.value = false;

  const onPointerMove = (moveEvent: PointerEvent) => {
    if (!draggingTrackId.value) {
      if (Math.abs(moveEvent.clientY - dragStartY) < 4) return;
      draggingTrackId.value = track.id;
      didDrag.value = true;
    }

    if (!listRef.value) return;

    const currentTrack = props.tracks.find((t) => t.id === draggingTrackId.value);
    if (!currentTrack) return;

    const currentIdx = props.tracks.indexOf(currentTrack);
    if (currentIdx === -1) return;

    const hoveredDirEl = findHoveredDirectory(moveEvent.clientX, moveEvent.clientY);
    const hoveredDirPath = hoveredDirEl?.dataset.dirPath ?? null;

    if (hoveredDirPath && hoveredDirPath !== currentTrack.dirPath) {
      hoverDirPath.value = hoveredDirPath;
      hoverTargetId.value = null;

      if (collapsedDirs.value[hoveredDirPath]) {
        collapsedDirs.value[hoveredDirPath] = false;
      }
      return;
    }

    hoverDirPath.value = null;

    const trackElements = Array.from(
      listRef.value.querySelectorAll<HTMLElement>("[data-track-id]")
    );
    hoverTargetId.value = null;

    for (const el of trackElements) {
      const targetId = el.dataset.trackId;
      if (!targetId || targetId === draggingTrackId.value) continue;

      const targetTrack = props.tracks.find((t) => t.id === targetId);
      if (!targetTrack) continue;

      const sameGroup =
        (currentTrack.dirPath ?? undefined) === (targetTrack.dirPath ?? undefined);
      if (!sameGroup) continue;

      const targetIdx = props.tracks.indexOf(targetTrack);
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (targetIdx < currentIdx && moveEvent.clientY < midY) {
        hoverTargetId.value = targetId;
        emit("reorder", currentIdx, targetIdx);
        break;
      } else if (targetIdx > currentIdx && moveEvent.clientY > midY) {
        hoverTargetId.value = targetId;
        emit("reorder", currentIdx, targetIdx);
        break;
      }
    }
  };

  const onPointerUp = (upEvent: PointerEvent) => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);

    const activeId = draggingTrackId.value;
    if (activeId) {
      const movedTrack = props.tracks.find((t) => t.id === activeId);
      const hoveredDirEl = findHoveredDirectory(upEvent.clientX, upEvent.clientY);
      const hoveredDirPath = hoveredDirEl?.dataset.dirPath;

      if (hoveredDirPath && hoveredDirPath !== movedTrack?.dirPath) {
        const targetDirName = hoveredDirEl?.dataset.dirName ?? hoveredDirPath;
        emit("moveToDir", activeId, hoveredDirPath, targetDirName);
      } else if (movedTrack?.dirPath && !hoveredDirPath) {
        emit("moveToDir", activeId, undefined, undefined);
      }
    }

    draggingTrackId.value = null;
    hoverTargetId.value = null;
    hoverDirPath.value = null;

    setTimeout(() => {
      didDrag.value = false;
    }, 0);
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
}

function handleRowClick(id: string) {
  if (didDrag.value) return;
  emit("select", id);
}

async function handleIncomingPaths(rawPaths: string[]) {
  isScanning.value = true;
  try {
    const grouped = await collectGroupedAudio(rawPaths);
    if (grouped.length > 0) {
      emit("addGrouped", grouped);
    }
  } finally {
    isScanning.value = false;
  }
}

async function openFilePicker() {
  menuOpen.value = false;
  const selected = await open({
    multiple: true,
    filters: [
      {
        name: "Audio",
        extensions: [...AUDIO_EXTENSIONS],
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
  const selected = await open({
    directory: true,
    multiple: true,
  });
  if (selected) {
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length > 0) {
      await handleIncomingPaths(paths);
    }
  }
}

function onDocumentClick(event: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) {
    menuOpen.value = false;
  }
  if (contextMenuRef.value && !contextMenuRef.value.contains(event.target as Node)) {
    closeContextMenu();
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    closeContextMenu();
    if (isCreatingDir.value) {
      cancelNewDirectory();
    }
    if (renamingDirPath.value) {
      cancelRenameDirectory();
    }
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
    <!-- Header -->
    <header
      class="flex items-center justify-between px-6 py-4 border-b border-zinc-800/80 shrink-0"
    >
      <div>
        <h1 class="text-sm font-semibold text-zinc-100">Audio List</h1>
        <p class="text-xs text-zinc-500">
          {{
            isScanning
              ? "Scanning for audio..."
              : draggingDirPath
              ? "Moving directory..."
              : draggingTrackId
              ? hoverDirPath
                ? "Drop into directory..."
                : "Reordering tracks..."
              : `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"}`
          }}
        </p>
      </div>

      <!-- Single Add Button + Menu -->
      <div ref="menuRef" class="relative">
        <button
          type="button"
          :disabled="isScanning"
          @click="menuOpen = !menuOpen"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-100 text-xs font-medium transition cursor-pointer"
        >
          <svg
            class="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add
          <svg
            class="w-3.5 h-3.5 text-zinc-400 transition-transform"
            :class="{ 'rotate-180': menuOpen }"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        <div
          v-if="menuOpen"
          class="absolute right-0 mt-1.5 w-40 rounded-lg border border-zinc-800 bg-zinc-900 shadow-lg py-1 z-20"
        >
          <button
            type="button"
            @click="openFilePicker"
            class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
          >
            <svg
              class="w-3.5 h-3.5 text-zinc-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
            Add Files
          </button>

          <button
            type="button"
            @click="openFolderPicker"
            class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
          >
            <svg
              class="w-3.5 h-3.5 text-zinc-400"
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
            Add Folder
          </button>
        </div>
      </div>
    </header>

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
          <!-- Simple Collapsible Directory with Bottom Line -->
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
              <li
                v-for="item in entry.items"
                :key="item.track.id"
                :data-track-id="item.track.id"
                @pointerdown="onRowPointerDown($event, item.queueIndex)"
                @click="handleRowClick(item.track.id)"
                class="group flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg transition-colors cursor-grab active:cursor-grabbing"
                :class="[
                  draggingTrackId === item.track.id
                    ? 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 z-20 relative'
                    : hoverTargetId === item.track.id
                    ? 'bg-zinc-800/60 ring-1 ring-zinc-600'
                    : item.track.id === currentTrackId
                    ? 'bg-zinc-800/90 text-zinc-100'
                    : 'text-zinc-300 hover:bg-zinc-900',
                ]"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <svg
                    class="w-3.5 h-3.5 shrink-0 transition-opacity duration-150"
                    :class="
                      draggingTrackId === item.track.id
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

                  <span
                    class="w-5 text-xs text-center tabular-nums shrink-0 text-zinc-500"
                  >
                    <span
                      v-if="item.track.id === currentTrackId && isPlaying"
                      class="inline-block w-2 h-2 rounded-full bg-emerald-400"
                    />
                    <span v-else>{{ item.displayNumber }}</span>
                  </span>
                  <span class="text-sm truncate">{{ item.track.name }}</span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-xs text-zinc-500 tabular-nums">
                    {{ formatTime(item.track.duration, "--:--") }}
                  </span>
                  <button
                    type="button"
                    @click.stop="emit('remove', item.track.id)"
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
            </ul>
          </li>

          <!-- Standalone Track -->
          <li
            v-else
            :data-track-id="entry.track.id"
            @pointerdown="onRowPointerDown($event, entry.queueIndex)"
            @click="handleRowClick(entry.track.id)"
            class="group flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg transition-all duration-150"
            :class="[
              draggingTrackId === entry.track.id
                ? 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 shadow-lg shadow-black/50 scale-[1.015] cursor-grabbing z-20 relative'
                : hoverTargetId === entry.track.id
                ? 'bg-zinc-800/60 ring-1 ring-zinc-600'
                : entry.track.id === currentTrackId
                ? 'bg-zinc-800/90 text-zinc-100 cursor-grab active:cursor-grabbing'
                : 'text-zinc-300 hover:bg-zinc-900 hover:ring-1 hover:ring-zinc-800 cursor-grab active:cursor-grabbing',
              dirDropSlot?.targetKind === 'track' &&
              dirDropSlot.targetId === entry.track.id &&
              !dirDropSlot.placeAfter
                ? 'border-t-2 border-emerald-400 rounded-t-none'
                : '',
              dirDropSlot?.targetKind === 'track' &&
              dirDropSlot.targetId === entry.track.id &&
              dirDropSlot.placeAfter
                ? 'border-b-2 border-emerald-400 rounded-b-none'
                : '',
            ]"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <svg
                class="w-3.5 h-3.5 shrink-0 transition-opacity duration-150"
                :class="
                  draggingTrackId === entry.track.id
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

              <span
                class="w-5 text-xs text-center tabular-nums shrink-0 text-zinc-500"
              >
                <span
                  v-if="entry.track.id === currentTrackId && isPlaying"
                  class="inline-block w-2 h-2 rounded-full bg-emerald-400"
                />
                <span v-else>{{ entry.displayNumber }}</span>
              </span>
              <span class="text-sm truncate">{{ entry.track.name }}</span>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <span class="text-xs text-zinc-500 tabular-nums">
                {{ formatTime(entry.track.duration, "--:--") }}
              </span>
              <button
                type="button"
                @click.stop="emit('remove', entry.track.id)"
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
      </ul>
    </div>

    <!-- Right-Click Context Menu -->
    <div
      v-if="contextMenu.open"
      ref="contextMenuRef"
      :style="{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }"
      class="fixed w-44 rounded-lg border border-zinc-800 bg-zinc-900 shadow-xl py-1 z-50"
    >
      <button
        v-if="contextMenu.targetDir"
        type="button"
        @click="startRenameDirectory(contextMenu.targetDir)"
        class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
      >
        <svg
          class="w-3.5 h-3.5 text-zinc-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        </svg>
        Rename Directory
      </button>

      <button
        type="button"
        @click="startNewDirectory"
        class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
      >
        <svg
          class="w-3.5 h-3.5 text-zinc-400"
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
          <line x1="12" y1="11" x2="12" y2="17" />
          <line x1="9" y1="14" x2="15" y2="14" />
        </svg>
        New Directory
      </button>
    </div>

    <!-- Drag Overlay -->
    <div
      v-if="isDragging"
      class="absolute inset-0 bg-zinc-950/80 border-2 border-dashed border-zinc-500 rounded-lg m-2 flex items-center justify-center pointer-events-none"
    >
      <p class="text-sm font-medium text-zinc-200">
        Drop audio files or folders to add
      </p>
    </div>
  </section>
</template>
