import { ref } from "vue";
import { join } from "@tauri-apps/api/path";
import { readDir } from "@tauri-apps/plugin-fs";
import type { ImportedMdeckTrack } from "../types";
import { isAudioPath, stripExtension } from "../utils/audio";

function getBaseName(filePath: string): string {
  const cleaned = filePath.replace(/[/\\]+$/, "");
  return cleaned.split(/[/\\]/).pop() ?? cleaned;
}

interface ScannedAudioFile {
  stem: string;
  fullNameLower: string;
  fullPath: string;
  dirName?: string;
}

async function scanAudioFiles(
  dirPath: string,
  dirName?: string,
  depth = 0,
  maxDepth = 2
): Promise<ScannedAudioFile[]> {
  const files: ScannedAudioFile[] = [];
  try {
    const entries = await readDir(dirPath);
    for (const entry of entries) {
      if (!entry.name) continue;
      const fullPath = await join(dirPath, entry.name);
      if (entry.isFile && isAudioPath(fullPath)) {
        files.push({
          stem: stripExtension(entry.name).toLowerCase(),
          fullNameLower: entry.name.toLowerCase(),
          fullPath,
          dirName,
        });
      } else if (entry.isDirectory && depth < maxDepth) {
        const nested = await scanAudioFiles(
          fullPath,
          dirName ?? entry.name,
          depth + 1,
          maxDepth
        );
        files.push(...nested);
      }
    }
  } catch {
    // Ignore unreadable entries
  }
  return files;
}

export function useMissingFolderMatch() {
  const isScanning = ref(false);

  async function matchTracksInFolder(
    folderPath: string,
    missingTracks: ImportedMdeckTrack[],
    onMatch: (trackId: string, matchedPath: string) => void
  ): Promise<number> {
    if (missingTracks.length === 0) return 0;

    isScanning.value = true;
    try {
      const rootFiles = await scanAudioFiles(folderPath, undefined, 0, 0);
      const entries = await readDir(folderPath).catch(() => []);
      const subFiles: ScannedAudioFile[] = [];

      for (const entry of entries) {
        if (!entry.isDirectory || !entry.name) continue;
        const subPath = await join(folderPath, entry.name);
        const found = await scanAudioFiles(subPath, entry.name, 1, 2);
        subFiles.push(...found);
      }

      const pool = [...rootFiles, ...subFiles];
      const claimed = new Set<string>();
      let matchedCount = 0;

      for (const track of missingTracks) {
        const expectedFull = getBaseName(track.filePath).toLowerCase();
        const expectedStem = stripExtension(track.name || expectedFull).toLowerCase();
        const trackDirLower = track.dirName?.trim().toLowerCase();

        const hit =
          pool.find(
            (f) =>
              !claimed.has(f.fullPath.toLowerCase()) &&
              trackDirLower &&
              f.dirName?.toLowerCase() === trackDirLower &&
              (f.fullNameLower === expectedFull || f.stem === expectedStem)
          ) ??
          pool.find(
            (f) =>
              !claimed.has(f.fullPath.toLowerCase()) &&
              (f.fullNameLower === expectedFull || f.stem === expectedStem)
          );

        if (hit) {
          claimed.add(hit.fullPath.toLowerCase());
          onMatch(track.id, hit.fullPath);
          matchedCount += 1;
        }
      }

      return matchedCount;
    } finally {
      isScanning.value = false;
    }
  }

  return {
    isScanning,
    matchTracksInFolder,
  };
}
