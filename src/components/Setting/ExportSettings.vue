<script setup lang="ts">
import { useExportSettings } from "../../composables/useExportSettings";
import SettingToggleRow from "./SettingToggleRow.vue";

const { settings } = useExportSettings();
</script>

<template>
  <div class="space-y-6 text-xs text-zinc-300">
    <SettingToggleRow
      v-model="settings.embedAudio"
      title="Embed Audio Files"
      description="Bundle all audio files inside the exported .mdeck file (larger file size, portable across devices)."
    />

    <SettingToggleRow
      v-model="settings.compress"
      bordered
      title="Compress File Size"
      description="Reduce exported .mdeck file size using zlib compression (longer export time)."
    />
  </div>
</template>
