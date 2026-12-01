<script setup lang="ts">
import {
  EQ_BANDS,
  EQ_PRESETS,
  usePlaybackSettings,
  type EqPresetId,
} from "../../composables/usePlaybackSettings";
import SettingToggleRow from "./SettingToggleRow.vue";

const { settings, setEqPreset, setEqBand } = usePlaybackSettings();

function formatDb(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}
</script>

<template>
  <div class="space-y-4">
    <SettingToggleRow
      v-model="settings.eqEnabled"
      title="Equalizer (EQ)"
      description="Adjust frequency bands or choose a preset."
      bordered
    />

    <div
      v-if="settings.eqEnabled"
      class="space-y-4 bg-zinc-900/60 border border-zinc-800/80 rounded-lg p-4"
    >
      <div class="flex items-center justify-between gap-3">
        <label for="eq-preset-select" class="text-[11px] text-zinc-400">Preset</label>
        <div class="flex items-center gap-2">
          <select
            id="eq-preset-select"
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
            {{ formatDb(settings.eqBands[idx]) }} dB
          </span>
          <div class="h-32 flex items-center justify-center">
            <input
              type="range"
              min="-12"
              max="12"
              step="0.5"
              :value="settings.eqBands[idx]"
              :aria-label="`${band.label} EQ band`"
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
</template>
