<script setup lang="ts">
import { usePlaybackSettings } from "../../composables/usePlaybackSettings";
import EqualizerPanel from "./EqualizerPanel.vue";
import SettingToggleRow from "./SettingToggleRow.vue";

const { settings } = usePlaybackSettings();
</script>

<template>
  <div class="space-y-6 text-xs text-zinc-300">
    <SettingToggleRow
      v-model="settings.autoPlayNext"
      title="Auto-Play Next Track"
      description="Automatically play the next track in the queue when the current track ends."
    />

    <!-- Crossfade -->
    <div class="space-y-3 pt-4 border-t border-zinc-800/70">
      <SettingToggleRow
        v-model="settings.crossfadeEnabled"
        title="Crossfade"
        description="Smoothly fade between tracks on automatic transitions."
      />

      <div v-if="settings.crossfadeEnabled" class="flex items-center gap-3 pl-1">
        <label for="crossfade-duration" class="text-[11px] text-zinc-400 w-24 shrink-0">
          Duration
        </label>
        <input
          id="crossfade-duration"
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

    <SettingToggleRow
      v-model="settings.equalizeVolume"
      title="Equalize Volume"
      description="Analyze track loudness and normalize volume across tracks."
      bordered
    />

    <SettingToggleRow
      v-model="settings.skipEmptySections"
      title="Skip Empty Audio Sections"
      description="Automatically skip leading and trailing silence at the start and end of tracks."
      bordered
    />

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

    <EqualizerPanel />
  </div>
</template>
