<script setup lang="ts">
import { useQueueSettings } from "../../composables/useQueueSettings";
import SettingToggleRow from "./SettingToggleRow.vue";

const { settings } = useQueueSettings();
</script>

<template>
  <div class="space-y-6 text-xs text-zinc-300">
    <SettingToggleRow
      v-model="settings.autoAddImportedToQueue"
      title="Auto-Add Imported Songs to Queue"
      description="Automatically add newly imported audio tracks to the queue."
    />
  </div>
</template>
