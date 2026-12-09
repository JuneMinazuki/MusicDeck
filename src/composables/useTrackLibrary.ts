import { onBeforeUnmount, ref } from "vue";
import { convertFileSrc } from "@tauri-apps/api/core";
import type {
  CustomDirectory,
  ImportMdeckResult,
  MdeckImportMode,
  Track,
} from "../types";
import {
  collectGroupedAudio,
  isAudioPath,
  stripExtension,
  type GroupedAudioInput,
} from "../utils/audio";

export interface DraftTrack {
  name: string;
  url: string;
  dirPath?: string;
  dirName?: string;
}

export function useTrackLibrary(
  onFirstTracksAdded?: (firstTrackId: string) => void
) {
  const tracks = ref<Track[]>([]);
  const customDirectories = ref<CustomDirectory[]>([]);

  function getNextOrder(): number {
    const trackMax = tracks.value.reduce(
      (max, t) => (typeof t.order === "number" && t.order > max ? t.order : max),
      -1
    );
    const dirMax = customDirectories.value.reduce(
      (max, d) => (typeof d.order === "number" && d.order > max ? d.order : max),
      -1
    );
    return Math.max(trackMax, dirMax) + 1;
  }

  function loadTrackDuration(track: Track) {
    const probe = new Audio();
    probe.preload = "metadata";
    probe.src = track.url;
    probe.addEventListener(
      "loadedmetadata",
      () => {
        if (Number.isFinite(probe.duration)) {
          track.duration = probe.duration;
        }
        probe.src = "";
      },
      { once: true }
    );
  }

  function appendTracks(items: DraftTrack[]) {
    if (items.length === 0) return;

    const newTracks: Track[] = items.map(({ name, url, dirPath, dirName }) => {
      const track: Track = {
        id: crypto.randomUUID(),
        name,
        url,
        duration: 0,
        dirPath,
        dirName,
        order: getNextOrder(),
      };
      loadTrackDuration(track);
      return track;
    });

    tracks.value.push(...newTracks);
    onFirstTracksAdded?.(newTracks[0].id);
  }

  function createDirectory(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;

    const id = crypto.randomUUID();
    const virtualPath = `virtual://${id}/${encodeURIComponent(trimmed)}`;

    customDirectories.value.push({
      id,
      name: trimmed,
      path: virtualPath,
      order: getNextOrder(),
    });
  }

  function renameDirectory(dirPath: string, newName: string) {
    const trimmed = newName.trim();
    if (!trimmed) return;

    const customDir = customDirectories.value.find((d) => d.path === dirPath);
    if (customDir) {
      customDir.name = trimmed;
    }

    for (const track of tracks.value) {
      if (track.dirPath === dirPath) {
        track.dirName = trimmed;
      }
    }
  }

  function deleteDirectory(dirPath: string) {
    if (!dirPath) return;

    customDirectories.value = customDirectories.value.filter(
      (d) => d.path !== dirPath
    );

    for (const track of tracks.value) {
      if (track.dirPath === dirPath) {
        track.dirPath = undefined;
        track.dirName = undefined;
      }
    }
  }

  function moveTrackToDir(trackId: string, dirPath?: string, dirName?: string) {
    const track = tracks.value.find((t) => t.id === trackId);
    if (!track) return;

    track.dirPath = dirPath;
    track.dirName = dirName;
  }

  function reorderTracks(fromIndex: number, toIndex: number) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= tracks.value.length ||
      toIndex >= tracks.value.length
    ) {
      return;
    }

    const [moved] = tracks.value.splice(fromIndex, 1);
    tracks.value.splice(toIndex, 0, moved);
  }

  function moveDirectoryToSlot(
    dirPath: string,
    targetItemId: string,
    targetKind: "track" | "directory",
    placeAfter: boolean
  ) {
    if (!dirPath || dirPath === targetItemId) return;

    interface VisualEntry {
      kind: "track" | "directory";
      id: string;
      order: number;
    }

    const dirMap = new Map<string, VisualEntry>();
    const entries: VisualEntry[] = [];

    for (const d of customDirectories.value) {
      const entry: VisualEntry = {
        kind: "directory",
        id: d.path,
        order: d.order ?? getNextOrder(),
      };
      dirMap.set(d.path, entry);
      entries.push(entry);
    }

    for (const t of tracks.value) {
      if (!t.dirPath) {
        entries.push({
          kind: "track",
          id: t.id,
          order: t.order ?? getNextOrder(),
        });
      } else if (!dirMap.has(t.dirPath)) {
        const entry: VisualEntry = {
          kind: "directory",
          id: t.dirPath,
          order: t.order ?? getNextOrder(),
        };
        dirMap.set(t.dirPath, entry);
        entries.push(entry);
      }
    }

    entries.sort((a, b) => a.order - b.order);

    const movingIdx = entries.findIndex(
      (e) => e.kind === "directory" && e.id === dirPath
    );
    const targetIdx = entries.findIndex(
      (e) => e.kind === targetKind && e.id === targetItemId
    );
    if (movingIdx === -1 || targetIdx === -1 || movingIdx === targetIdx) return;

    const [movingEntry] = entries.splice(movingIdx, 1);
    const adjustedTargetIdx = entries.findIndex(
      (e) => e.kind === targetKind && e.id === targetItemId
    );
    const insertAt = placeAfter ? adjustedTargetIdx + 1 : adjustedTargetIdx;
    entries.splice(insertAt, 0, movingEntry);

    const orderById = new Map<string, number>();
    entries.forEach((entry, idx) => {
      orderById.set(`${entry.kind}:${entry.id}`, idx);
    });

    for (const d of customDirectories.value) {
      const nextOrder = orderById.get(`directory:${d.path}`);
      if (nextOrder !== undefined) d.order = nextOrder;
    }

    for (const t of tracks.value) {
      if (!t.dirPath) {
        const nextOrder = orderById.get(`track:${t.id}`);
        if (nextOrder !== undefined) t.order = nextOrder;
      } else {
        const dirOrder = orderById.get(`directory:${t.dirPath}`);
        if (dirOrder !== undefined) t.order = dirOrder;
      }
    }
  }

  function addGroupedAudio(items: GroupedAudioInput[]) {
    const validItems = items.filter((item) => isAudioPath(item.filePath));
    appendTracks(
      validItems.map(({ filePath, dirPath, dirName }) => {
        const filename = filePath.split(/[/\\]/).pop() ?? filePath;
        return {
          name: stripExtension(filename),
          url: convertFileSrc(filePath),
          dirPath,
          dirName,
        };
      })
    );
  }

  async function addPaths(paths: string[]) {
    const grouped = await collectGroupedAudio(paths);
    addGroupedAudio(grouped);
  }

  function removeTrackById(id: string): { idx: number; removed: Track } | null {
    const idx = tracks.value.findIndex((t) => t.id === id);
    if (idx === -1) return null;

    const [removed] = tracks.value.splice(idx, 1);
    if (removed.url.startsWith("blob:")) {
      URL.revokeObjectURL(removed.url);
    }
    return { idx, removed };
  }

  function loadMdeckData(data: ImportMdeckResult, mode: MdeckImportMode) {
    if (mode === "replace") {
      for (const track of tracks.value) {
        if (track.url.startsWith("blob:")) {
          URL.revokeObjectURL(track.url);
        }
      }
      tracks.value = [];
      customDirectories.value = [];
    }

    const baseOrder = mode === "merge" ? getNextOrder() : 0;

    const existingDirPaths = new Set(customDirectories.value.map((d) => d.path));
    for (const dir of data.directories) {
      if (!existingDirPaths.has(dir.path)) {
        customDirectories.value.push({
          ...dir,
          id: mode === "merge" ? crypto.randomUUID() : dir.id,
          order:
            typeof dir.order === "number" ? baseOrder + dir.order : getNextOrder(),
        });
        existingDirPaths.add(dir.path);
      }
    }

    const validTracks = data.tracks.filter((t) => !t.missing);
    const newTracks: Track[] = validTracks.map((t, idx) => {
      const track: Track = {
        id: mode === "merge" ? crypto.randomUUID() : t.id,
        name: t.name,
        url: convertFileSrc(t.filePath),
        filePath: t.filePath,
        duration: t.duration,
        dirPath: t.dirPath,
        dirName: t.dirName,
        order:
          typeof t.order === "number"
            ? baseOrder + t.order
            : baseOrder + idx,
      };
      if (!track.duration) {
        loadTrackDuration(track);
      }
      return track;
    });

    if (newTracks.length > 0) {
      tracks.value.push(...newTracks);
      onFirstTracksAdded?.(newTracks[0].id);
    }
  }

  onBeforeUnmount(() => {
    for (const track of tracks.value) {
      if (track.url.startsWith("blob:")) {
        URL.revokeObjectURL(track.url);
      }
    }
  });

  return {
    tracks,
    customDirectories,
    createDirectory,
    renameDirectory,
    deleteDirectory,
    moveTrackToDir,
    reorderTracks,
    moveDirectoryToSlot,
    addGroupedAudio,
    addPaths,
    removeTrackById,
    loadMdeckData,
  };
}
