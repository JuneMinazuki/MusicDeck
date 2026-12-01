<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

type SettingCategoryId = "general" | "playback" | "library";

interface SettingCategory {
  id: SettingCategoryId;
  label: string;
}

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const categories: SettingCategory[] = [
  { id: "general", label: "General" },
  { id: "playback", label: "Playback" },
  { id: "library", label: "Library" },
];

const activeCategory = ref<SettingCategoryId>("general");

const currentCategoryLabel = computed(
  () => categories.find((c) => c.id === activeCategory.value)?.label ?? "Settings"
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activeCategory.value = "general";
    }
  }
);

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    emit("close");
  }
}

onMounted(() => {
  document.addEventListener("keydown", onKeyDown);
});

onUnmounted(() => {
  document.removeEventListener("keydown", onKeyDown);
});
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 w-screen h-screen flex flex-col bg-zinc-950 text-zinc-100 select-none"
  >
    <!-- Top Bar -->
    <div class="flex items-center justify-between border-b border-zinc-800 px-6 py-4 shrink-0">
      <h3 class="text-sm font-medium text-zinc-100">Settings</h3>
      <button
        type="button"
        @click="emit('close')"
        aria-label="Close settings"
        class="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 transition cursor-pointer"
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

    <!-- Two-Column Body -->
    <div class="flex-1 flex min-h-0">
      <!-- Left: Preference Groups -->
      <aside class="w-56 shrink-0 border-r border-zinc-800 bg-zinc-900/40 p-3 space-y-1">
        <button
          v-for="category in categories"
          :key="category.id"
          type="button"
          @click="activeCategory = category.id"
          class="w-full flex items-center px-3 py-2 rounded-md text-xs font-medium text-left transition cursor-pointer"
          :class="
            activeCategory === category.id
              ? 'bg-zinc-800 text-zinc-100'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
          "
        >
          {{ category.label }}
        </button>
      </aside>

      <!-- Right: Setting Detail -->
      <section class="flex-1 overflow-y-auto p-6">
        <div class="max-w-2xl space-y-4">
          <div class="border-b border-zinc-800/80 pb-3">
            <h4 class="text-xs font-medium uppercase tracking-wider text-zinc-400">
              {{ currentCategoryLabel }}
            </h4>
          </div>

          <div v-if="activeCategory === 'general'" class="space-y-3 text-xs text-zinc-300">
            <p class="text-zinc-500">General preferences will appear here.</p>
          </div>

          <div v-else-if="activeCategory === 'playback'" class="space-y-3 text-xs text-zinc-300">
            <p class="text-zinc-500">Playback preferences will appear here.</p>
          </div>

          <div v-else-if="activeCategory === 'library'" class="space-y-3 text-xs text-zinc-300">
            <p class="text-zinc-500">Library preferences will appear here.</p>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
