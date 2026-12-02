<script setup lang="ts">
defineProps<{
  title: string;
  description: string;
  bordered?: boolean;
}>();

const model = defineModel<boolean>({ required: true });
</script>

<template>
  <div
    class="flex items-center justify-between gap-4"
    :class="{ 'pt-4 border-t border-zinc-800/70': bordered }"
  >
    <div>
      <p class="font-medium text-zinc-200">{{ title }}</p>
      <p class="text-[11px] text-zinc-500 mt-0.5">{{ description }}</p>
    </div>
    <button
      type="button"
      role="switch"
      :aria-checked="model"
      @click="model = !model"
      class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
      :class="model ? 'bg-zinc-100' : 'bg-zinc-700'"
    >
      <span
        class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
        :class="model ? 'translate-x-4' : 'translate-x-0'"
      />
    </button>
  </div>
</template>
