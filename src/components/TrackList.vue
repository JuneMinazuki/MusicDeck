<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { Track } from "../types";
import { AUDIO_EXTENSIONS, collectAudioPaths, formatTime } from "../utils/audio";

const props = defineProps<{
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
}>();

const emit = defineEmits<{
  addPaths: [paths: string[]];
  select: [id: string];
  remove: [id: string];
  reorder: [fromIndex: number, toIndex: number];
}>();

const isDragging = ref(false);
const isScanning = ref(false);
const menuOpen = ref(false);
const menuRef = ref<HTMLElement | null>(null);
let unlistenDragDrop: (() => void) | null = null;

// --- Reorder Drag State ---
const listRef = ref<HTMLElement | null>(null);
const draggingTrackId = ref<string | null>(null);
const hoverTargetId = ref<string | null>(null);
const didReorder = ref(false);
let dragStartY = 0;

function onRowPointerDown(event: PointerEvent, index: number) {
  if (event.button !== 0 || (event.target as HTMLElement).closest("button")) {
    return;
  }

  const track = props.tracks[index];
  if (!track) return;

  dragStartY = event.clientY;
  didReorder.value = false;

  const onPointerMove = (moveEvent: PointerEvent) => {
    if (!draggingTrackId.value) {
      if (Math.abs(moveEvent.clientY - dragStartY) < 4) return;
      draggingTrackId.value = track.id;
      didReorder.value = true;
    }

    if (!listRef.value) return;

    const currentIdx = props.tracks.findIndex((t) => t.id === draggingTrackId.value);
    if (currentIdx === -1) return;

    const items = Array.from(listRef.value.children) as HTMLElement[];
    hoverTargetId.value = null;

    for (let i = 0; i < items.length; i++) {
      if (i === currentIdx) continue;
      const rect = items[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (i < currentIdx && moveEvent.clientY < midY) {
        hoverTargetId.value = props.tracks[i].id;
        emit("reorder", currentIdx, i);
        break;
      } else if (i > currentIdx && moveEvent.clientY > midY) {
        hoverTargetId.value = props.tracks[i].id;
        emit("reorder", currentIdx, i);
        break;
      }
    }
  };

  const onPointerUp = () => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    draggingTrackId.value = null;
    hoverTargetId.value = null;

    setTimeout(() => {
      didReorder.value = false;
    }, 0);
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
}

function handleRowClick(id: string) {
  if (didReorder.value) return;
  emit("select", id);
}

async function handleIncomingPaths(rawPaths: string[]) {
  isScanning.value = true;
  try {
    const audioPaths = await collectAudioPaths(rawPaths);
    if (audioPaths.length > 0) {
      emit("addPaths", audioPaths);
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
}

onMounted(async () => {
  document.addEventListener("click", onDocumentClick);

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
  unlistenDragDrop?.();
});
</script>

<template>
  <section class="flex-1 flex flex-col min-w-0 bg-zinc-950 relative">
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
              : draggingTrackId
              ? "Reordering tracks..."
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

    <!-- Track List or Empty State -->
    <div class="flex-1 overflow-y-auto p-3">
      <div
        v-if="tracks.length === 0"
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
          or click to browse files from your computer
        </p>
      </div>

      <ul
        ref="listRef"
        v-else
        class="space-y-1 select-none"
        :class="{ 'cursor-grabbing': draggingTrackId }"
      >
        <li
          v-for="(track, index) in tracks"
          :key="track.id"
          @pointerdown="onRowPointerDown($event, index)"
          @click="handleRowClick(track.id)"
          class="group flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg transition-all duration-150"
          :class="[
            draggingTrackId === track.id
              ? 'bg-zinc-800 text-zinc-100 ring-1 ring-emerald-400/60 shadow-lg shadow-black/50 scale-[1.015] cursor-grabbing z-20 relative'
              : hoverTargetId === track.id
              ? 'bg-zinc-800/60 ring-1 ring-zinc-600'
              : track.id === currentTrackId
              ? 'bg-zinc-800/90 text-zinc-100 cursor-grab active:cursor-grabbing'
              : 'text-zinc-300 hover:bg-zinc-900 hover:ring-1 hover:ring-zinc-800 cursor-grab active:cursor-grabbing',
          ]"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <!-- Grip Handle -->
            <svg
              class="w-3.5 h-3.5 shrink-0 transition-colors"
              :class="
                draggingTrackId === track.id
                  ? 'text-emerald-400'
                  : 'text-zinc-600 group-hover:text-zinc-300'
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

            <span class="w-5 text-xs text-center tabular-nums shrink-0 text-zinc-500">
              <span
                v-if="track.id === currentTrackId && isPlaying"
                class="inline-block w-2 h-2 rounded-full bg-emerald-400"
              />
              <span v-else>{{ index + 1 }}</span>
            </span>
            <span class="text-sm truncate">{{ track.name }}</span>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs text-zinc-500 tabular-nums">
              {{ formatTime(track.duration, "--:--") }}
            </span>
            <button
              type="button"
              @click.stop="emit('remove', track.id)"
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
