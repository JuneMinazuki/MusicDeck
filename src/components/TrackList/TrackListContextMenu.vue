<script setup lang="ts">
import { ref } from "vue";
import type { TargetDirectory } from "../../types/trackList";

defineProps<{
  open: boolean;
  x: number;
  y: number;
  targetDir: TargetDirectory | null;
}>();

const emit = defineEmits<{
  renameDirectory: [dir: TargetDirectory];
  deleteDirectory: [dir: TargetDirectory];
  newDirectory: [];
  importMdeck: [];
  exportMdeck: [];
}>();

const menuRef = ref<HTMLElement | null>(null);

defineExpose({
  menuRef,
});
</script>

<template>
  <div
    v-if="open"
    ref="menuRef"
    :style="{ top: `${y}px`, left: `${x}px` }"
    class="fixed w-44 rounded-lg border border-zinc-800 bg-zinc-900 shadow-xl py-1 z-50"
  >
    <button
      v-if="targetDir"
      type="button"
      @click="emit('renameDirectory', targetDir)"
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
      v-if="targetDir"
      type="button"
      @click="emit('deleteDirectory', targetDir)"
      class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-red-400 hover:bg-zinc-800 transition cursor-pointer"
    >
      <svg
        class="w-3.5 h-3.5 text-red-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
      Delete Directory
    </button>

    <button
      type="button"
      @click="emit('newDirectory')"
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

    <div class="my-1 border-t border-zinc-800" />

    <button
      type="button"
      @click="emit('importMdeck')"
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
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      Import
    </button>

    <button
      type="button"
      @click="emit('exportMdeck')"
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
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </svg>
      Export
    </button>
  </div>
</template>
