<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  EQ_BANDS,
  EQ_PRESETS,
  usePlaybackSettings,
  type EqPresetId,
} from "../../composables/usePlaybackSettings";

const { settings, setEqPreset, setEqBand } = usePlaybackSettings();

type SettingCategoryId = "playback";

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
  { id: "playback", label: "Playback" },
];

const activeCategory = ref<SettingCategoryId>("playback");

const currentCategoryLabel = computed(
  () => categories.find((c) => c.id === activeCategory.value)?.label ?? "Settings"
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activeCategory.value = "playback";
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

    <div class="flex-1 flex min-h-0">
      <!-- Preference Groups -->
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

      <!-- Setting Detail -->
      <section class="flex-1 overflow-y-auto p-6">
        <div class="max-w-2xl space-y-4">
          <div class="border-b border-zinc-800/80 pb-3">
            <h4 class="text-xs font-medium uppercase tracking-wider text-zinc-400">
              {{ currentCategoryLabel }}
            </h4>
          </div>

          <div v-if="activeCategory === 'playback'" class="space-y-6 text-xs text-zinc-300">
            <!-- Auto-Play Next -->
            <div class="flex items-center justify-between gap-4">
              <div>
                <p class="font-medium text-zinc-200">Auto-Play Next Track</p>
                <p class="text-[11px] text-zinc-500 mt-0.5">
                  Automatically play the next track in the queue when the current track ends.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="settings.autoPlayNext"
                @click="settings.autoPlayNext = !settings.autoPlayNext"
                class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
                :class="settings.autoPlayNext ? 'bg-zinc-100' : 'bg-zinc-700'"
              >
                <span
                  class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
                  :class="settings.autoPlayNext ? 'translate-x-4' : 'translate-x-0'"
                />
              </button>
            </div>

            <!-- Crossfade -->
            <div class="space-y-3 pt-4 border-t border-zinc-800/70">
              <div class="flex items-center justify-between gap-4">
                <div>
                  <p class="font-medium text-zinc-200">Crossfade</p>
                  <p class="text-[11px] text-zinc-500 mt-0.5">
                    Smoothly fade between tracks on automatic transitions.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.crossfadeEnabled"
                  @click="settings.crossfadeEnabled = !settings.crossfadeEnabled"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
                  :class="settings.crossfadeEnabled ? 'bg-zinc-100' : 'bg-zinc-700'"
                >
                  <span
                    class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
                    :class="settings.crossfadeEnabled ? 'translate-x-4' : 'translate-x-0'"
                  />
                </button>
              </div>

              <div v-if="settings.crossfadeEnabled" class="flex items-center gap-3 pl-1">
                <span class="text-[11px] text-zinc-400 w-24 shrink-0">Duration</span>
                <input
                  type="range"
                  min="1"
                  max="12"
                  step="1"
                  v-model.number="settings.crossfadeDuration"
                  class="flex-1 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-100"
                />
                <span class="text-[11px] text-zinc-300 tabular-nums w-8 text-right">
                  {{ settings.crossfadeDuration }}s
                </span>
              </div>
            </div>

            <!-- Equalize Volume -->
            <div class="flex items-center justify-between gap-4 pt-4 border-t border-zinc-800/70">
              <div>
                <p class="font-medium text-zinc-200">Equalize Volume</p>
                <p class="text-[11px] text-zinc-500 mt-0.5">
                  Analyze track loudness and normalize volume across tracks.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="settings.equalizeVolume"
                @click="settings.equalizeVolume = !settings.equalizeVolume"
                class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
                :class="settings.equalizeVolume ? 'bg-zinc-100' : 'bg-zinc-700'"
              >
                <span
                  class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
                  :class="settings.equalizeVolume ? 'translate-x-4' : 'translate-x-0'"
                />
              </button>
            </div>

            <!-- Skip Empty Audio Sections -->
            <div class="flex items-center justify-between gap-4 pt-4 border-t border-zinc-800/70">
              <div>
                <p class="font-medium text-zinc-200">Skip Empty Audio Sections</p>
                <p class="text-[11px] text-zinc-500 mt-0.5">
                  Automatically skip leading and trailing silence at the start and end of tracks.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="settings.skipEmptySections"
                @click="settings.skipEmptySections = !settings.skipEmptySections"
                class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
                :class="settings.skipEmptySections ? 'bg-zinc-100' : 'bg-zinc-700'"
              >
                <span
                  class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
                  :class="settings.skipEmptySections ? 'translate-x-4' : 'translate-x-0'"
                />
              </button>
            </div>

            <!-- Time Display Mode -->
            <div class="flex items-center justify-between gap-4 pt-4 border-t border-zinc-800/70">
              <div>
                <p class="font-medium text-zinc-200">Audio Time Display</p>
                <p class="text-[11px] text-zinc-500 mt-0.5">
                  Choose whether the player shows elapsed time or time remaining. You can also click the time in the player.
                </p>
              </div>
              <div class="inline-flex rounded-md bg-zinc-900 border border-zinc-800 p-0.5 shrink-0">
                <button
                  type="button"
                  @click="settings.timeDisplayMode = 'current'"
                  class="px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer"
                  :class="
                    settings.timeDisplayMode === 'current'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  "
                >
                  Current
                </button>
                <button
                  type="button"
                  @click="settings.timeDisplayMode = 'remaining'"
                  class="px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer"
                  :class="
                    settings.timeDisplayMode === 'remaining'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  "
                >
                  Remaining
                </button>
              </div>
            </div>

            <!-- Equalizer (EQ) -->
            <div class="space-y-4 pt-4 border-t border-zinc-800/70">
              <div class="flex items-center justify-between gap-4">
                <div>
                  <p class="font-medium text-zinc-200">Equalizer (EQ)</p>
                  <p class="text-[11px] text-zinc-500 mt-0.5">
                    Adjust frequency bands or choose a preset.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.eqEnabled"
                  @click="settings.eqEnabled = !settings.eqEnabled"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
                  :class="settings.eqEnabled ? 'bg-zinc-100' : 'bg-zinc-700'"
                >
                  <span
                    class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-zinc-950 shadow transition"
                    :class="settings.eqEnabled ? 'translate-x-4' : 'translate-x-0'"
                  />
                </button>
              </div>

              <div v-if="settings.eqEnabled" class="space-y-4 bg-zinc-900/60 border border-zinc-800/80 rounded-lg p-4">
                <div class="flex items-center justify-between gap-3">
                  <label class="text-[11px] text-zinc-400">Preset</label>
                  <div class="flex items-center gap-2">
                    <select
                      :value="settings.eqPreset"
                      @change="setEqPreset(($event.target as HTMLSelectElement).value as EqPresetId)"
                      class="bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-zinc-600 cursor-pointer"
                    >
                      <option
                        v-for="(preset, key) in EQ_PRESETS"
                        :key="key"
                        :value="key"
                      >
                        {{ preset.label }}
                      </option>
                      <option value="custom">Custom</option>
                    </select>
                    <button
                      type="button"
                      @click="setEqPreset('flat')"
                      class="px-2 py-1 rounded text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div class="grid grid-cols-5 gap-3 pt-1">
                  <div
                    v-for="(band, idx) in EQ_BANDS"
                    :key="band.frequency"
                    class="flex flex-col items-center gap-2"
                  >
                    <span class="text-[11px] text-zinc-300 tabular-nums">
                      {{ settings.eqBands[idx] > 0 ? `+${settings.eqBands[idx]}` : settings.eqBands[idx] }} dB
                    </span>
                    <div class="h-32 flex items-center justify-center">
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="0.5"
                        :value="settings.eqBands[idx]"
                        @input="setEqBand(idx, Number(($event.target as HTMLInputElement).value))"
                        style="writing-mode: vertical-lr; direction: rtl;"
                        class="h-28 w-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-100"
                      />
                    </div>
                    <span class="text-[11px] text-zinc-400 tabular-nums">
                      {{ band.label }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
