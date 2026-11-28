import { computed, type Ref } from "vue";
import type { CustomDirectory, Track } from "../types";
import type {
  DirectoryEntry,
  NumberedRenderEntry,
  RenderEntry,
} from "../types/trackList";

export function useTrackListEntries(
  tracks: Ref<Track[]>,
  customDirectories: Ref<CustomDirectory[]>
) {
  const renderEntries = computed<RenderEntry[]>(() => {
    const result: RenderEntry[] = [];
    const dirMap = new Map<string, DirectoryEntry>();
    let fallbackOrder = 0;

    for (const customDir of customDirectories.value) {
      if (!dirMap.has(customDir.path)) {
        const entry: DirectoryEntry = {
          kind: "directory",
          dirPath: customDir.path,
          dirName: customDir.name,
          items: [],
          order: customDir.order ?? fallbackOrder++,
        };
        dirMap.set(customDir.path, entry);
        result.push(entry);
      }
    }

    tracks.value.forEach((track, queueIndex) => {
      const order = track.order ?? fallbackOrder++;
      if (!track.dirPath) {
        result.push({ kind: "track", track, queueIndex, order });
        return;
      }

      let group = dirMap.get(track.dirPath);
      if (!group) {
        group = {
          kind: "directory",
          dirPath: track.dirPath,
          dirName: track.dirName ?? track.dirPath,
          items: [],
          order,
        };
        dirMap.set(track.dirPath, group);
        result.push(group);
      } else if (typeof track.order === "number") {
        group.order = Math.min(group.order, track.order);
      }

      group.items.push({ kind: "track", track, queueIndex, order });
    });

    return result.sort((a, b) => a.order - b.order);
  });

  const numberedEntries = computed<NumberedRenderEntry[]>(() => {
    let counter = 0;

    return renderEntries.value.map((entry) => {
      if (entry.kind === "track") {
        counter += 1;
        return {
          ...entry,
          displayNumber: counter,
        };
      }

      return {
        ...entry,
        items: entry.items.map((item) => {
          counter += 1;
          return {
            ...item,
            displayNumber: counter,
          };
        }),
      };
    });
  });

  return {
    numberedEntries,
  };
}
