<script setup lang="ts">
import type { MdeckImportMode } from "../../types";

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [mode: MdeckImportMode];
}>();
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl text-zinc-100">
      <h2 class="text-base font-semibold tracking-tight mb-2">Import .mdeck</h2>
      <p class="text-xs text-zinc-400 mb-4">
        You already have tracks loaded. How would you like to import this .mdeck file?
      </p>

      <div class="flex flex-col gap-2 mb-4">
        <button
          type="button"
          class="w-full text-left px-3.5 py-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 hover:border-emerald-500/60 hover:bg-zinc-800/70 transition-colors"
          @click="emit('select', 'replace')"
        >
          <div class="text-sm font-medium text-zinc-100">Replace current tracklist</div>
          <div class="text-xs text-zinc-400">Clear existing tracks and directories, then load the .mdeck.</div>
        </button>

        <button
          type="button"
          class="w-full text-left px-3.5 py-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 hover:border-emerald-500/60 hover:bg-zinc-800/70 transition-colors"
          @click="emit('select', 'merge')"
        >
          <div class="text-sm font-medium text-zinc-100">Merge with current tracklist</div>
          <div class="text-xs text-zinc-400">Append the .mdeck tracks and directories to your current list.</div>
        </button>
      </div>

      <div class="flex justify-end">
        <button
          type="button"
          class="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors"
          @click="emit('close')"
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
</template>
