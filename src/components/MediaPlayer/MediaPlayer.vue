<script setup lang="ts">
import { computed } from "vue";
import type { RepeatMode, Track } from "../../types";
import { formatTime } from "../../utils/audio";
import { usePlaybackSettings } from "../../composables/usePlaybackSettings";
import PlayerControls from "./PlayerControls.vue";

const { settings, toggleTimeDisplayMode } = usePlaybackSettings();

const formattedPrimaryTime = computed(() => {
  if (settings.value.timeDisplayMode === "remaining" && props.duration > 0) {
    const remaining = Math.max(0, props.duration - props.currentTime);
    return `-${formatTime(remaining)}`;
  }
  return formatTime(props.currentTime);
});

const props = defineProps<{
  track: Track | null;
  nextTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  hasPrev: boolean;
  hasNext: boolean;
  isRandom: boolean;
  repeatMode: RepeatMode;
}>();

const emit = defineEmits<{
  togglePlay: [];
  prev: [];
  next: [];
  seek: [time: number];
  "update:volume": [volume: number];
  "update:isRandom": [value: boolean];
  "update:repeatMode": [mode: RepeatMode];
  openSettings: [];
}>();

function onSeekInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit("seek", Number(target.value));
}

function onVolumeInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit("update:volume", Number(target.value));
}

function cycleRepeat() {
  const order: RepeatMode[] = ["off", "all", "one"];
  const next = order[(order.indexOf(props.repeatMode) + 1) % order.length];
  emit("update:repeatMode", next);
}
</script>

<template>
  <aside
    class="w-80 shrink-0 border-r border-zinc-800 bg-zinc-900/50 px-6 pb-6 pt-3 flex flex-col justify-between select-none"
  >
    <!-- Current Track & Up Next -->
    <div class="space-y-6 mt-2">
      <div>
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            {{ track ? (isPlaying ? "Now Playing" : "Paused") : "Now Playing" }}
          </span>
          <button
            type="button"
            @click="emit('openSettings')"
            title="Settings"
            aria-label="Settings"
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
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0-.33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
        <h2
          class="text-base font-medium text-zinc-100 truncate mt-1.5"
          :title="track?.name ?? 'No track selected'"
        >
          {{ track ? track.name : "No track selected" }}
        </h2>
        <p v-if="!track" class="text-xs text-zinc-500 mt-1">
          Add audio on the right
        </p>
      </div>

      <!-- Up Next -->
      <div class="pt-4 border-t border-zinc-800/70">
        <span class="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Next Up
        </span>
        <p
          v-if="repeatMode === 'one' && track"
          class="text-xs text-zinc-300 truncate mt-1.5"
          :title="track.name"
        >
          {{ track.name }} <span class="text-zinc-500">(Repeating)</span>
        </p>
        <p
          v-else-if="nextTrack"
          class="text-xs text-zinc-300 truncate mt-1.5"
          :title="nextTrack.name"
        >
          {{ nextTrack.name }}
        </p>
        <p v-else class="text-xs text-zinc-600 mt-1.5">
          No upcoming track
        </p>
      </div>
    </div>

    <!-- Controls -->
    <div class="space-y-5">
      <!-- Seek Bar -->
      <div class="space-y-1.5">
        <input
          type="range"
          min="0"
          :max="duration || 0"
          step="0.1"
          :value="currentTime"
          :disabled="!track"
          @input="onSeekInput"
          class="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed"
        />
        <div class="flex justify-between text-[11px] text-zinc-500 tabular-nums">
          <button
            type="button"
            @click="toggleTimeDisplayMode"
            :title="
              settings.timeDisplayMode === 'remaining'
                ? 'Showing time remaining (click to show elapsed)'
                : 'Showing elapsed time (click to show remaining)'
            "
            class="hover:text-zinc-300 transition cursor-pointer tabular-nums"
          >
            {{ formattedPrimaryTime }}
          </button>
          <span>{{ formatTime(duration) }}</span>
        </div>
      </div>

      <PlayerControls
        :has-track="Boolean(track)"
        :is-playing="isPlaying"
        :has-prev="hasPrev"
        :has-next="hasNext"
        :is-random="isRandom"
        :repeat-mode="repeatMode"
        @toggle-random="emit('update:isRandom', !isRandom)"
        @prev="emit('prev')"
        @toggle-play="emit('togglePlay')"
        @next="emit('next')"
        @cycle-repeat="cycleRepeat"
      />

      <!-- Volume -->
      <div class="flex items-center gap-2.5 pt-1">
        <svg
          class="w-4 h-4 text-zinc-400 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path v-if="volume > 0" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="volume"
          @input="onVolumeInput"
          aria-label="Volume"
          class="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-300"
        />
      </div>
    </div>
  </aside>
</template>
