<script setup lang="ts">
import { ref } from "vue";

defineProps<{
  activeTab: "list" | "queue";
  isScanning: boolean;
  draggingDirPath: string | null;
  draggingTrackId: string | null;
  hoverDirPath: string | null;
  trackCount: number;
  queueCount: number;
  isQueueCustomized: boolean;
  menuOpen: boolean;
}>();

const emit = defineEmits<{
  "update:activeTab": [tab: "list" | "queue"];
  "update:menuOpen": [value: boolean];
  addFiles: [];
  addFolder: [];
  resetQueue: [];
}>();

const menuRef = ref<HTMLElement | null>(null);

defineExpose({
  menuRef,
});
</script>

<template>
  <header class="border-b border-zinc-800/80 shrink-0">
    <div class="flex items-stretch border-b border-zinc-800/60">
      <button
        type="button"
        @click="emit('update:activeTab', 'list')"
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
        @click="emit('update:activeTab', 'queue')"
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

    <!-- Sub-bar Below Tabs -->
    <div class="flex items-center justify-between min-h-[52px] px-6 py-3">
      <p class="text-xs text-zinc-500 tabular-nums">
        <template v-if="activeTab === 'list'">
          {{
            isScanning
              ? "Scanning for audio..."
              : draggingDirPath
              ? "Moving directory..."
              : draggingTrackId
              ? hoverDirPath
                ? "Drop into directory..."
                : "Reordering tracks..."
              : `${trackCount} ${trackCount === 1 ? "audio file" : "audio files"}`
          }}
        </template>
        <template v-else>
          {{ `${queueCount} ${queueCount === 1 ? "audio file" : "audio files"} in queue` }}
        </template>
      </p>

      <div v-if="activeTab === 'list'" ref="menuRef" class="relative">
        <button
          type="button"
          :disabled="isScanning"
          @click="emit('update:menuOpen', !menuOpen)"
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
            @click="emit('addFiles')"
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
            @click="emit('addFolder')"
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

      <button
        v-else-if="isQueueCustomized"
        type="button"
        @click="emit('resetQueue')"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition cursor-pointer"
      >
        Sync to list
      </button>
    </div>
  </header>
</template>
