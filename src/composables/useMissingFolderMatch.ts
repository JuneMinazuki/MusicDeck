import { ref } from "vue";
import { join } from "@tauri-apps/api/path";
import { readDir } from "@tauri-apps/plugin-fs";
import type { ImportedMdeckTrack } from "../types";
import { isAudioPath, stripExtension } from "../utils/audio";

export interface FolderTrackMatch {
  missingTrack: ImportedMdeckTrack;
  matchedPath: string;
  matchedFileName: string;
  matchedDirName?: string;
}

function getParentDir(filePath: string): string | null {
  const normalized = filePath.replace(/\\/g, "/");
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash <= 0) return null;
  const dir = normalized.slice(0, lastSlash);
  // Preserve Windows drive root like "C:/" if needed
  return /^[A-Za-z]:$/.test(dir) ? `${dir}/` : dir;
}

function getBaseName(filePath: string): string {
  const cleaned = filePath.replace(/[/\\]+$/, "");
  return cleaned.split(/[/\\]/).pop() ?? cleaned;
}

interface ScannedFile {
  name: string;
  stem: string;
  fullNameLower: string;
  fullPath: string;
  dirName?: string;
}

async function collectFilesInDir(
  dirPath: string,
  dirName?: string,
  depth = 0,
  maxDepth = 2
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = [];
  try {
    const entries = await readDir(dirPath);
    for (const entry of entries) {
      if (!entry.name) continue;
      const fullPath = await join(dirPath, entry.name);
      if (entry.isFile && isAudioPath(fullPath)) {
        results.push({
          name: entry.name,
          stem: stripExtension(entry.name).toLowerCase(),
          fullNameLower: entry.name.toLowerCase(),
          fullPath,
          dirName,
        });
      } else if (entry.isDirectory && depth < maxDepth) {
        const subFiles = await collectFilesInDir(
          fullPath,
          dirName ?? entry.name,
          depth + 1,
          maxDepth
        );
        results.push(...subFiles);
      }
    }
  } catch {
    // Unreadable or non-directory
  }
  return results;
}

export function useMissingFolderMatch() {
  const pendingMatches = ref<FolderTrackMatch[]>([]);
  const matchedFolderPath = ref<string | null>(null);
  const existingSubdirs = ref<string[]>([]);
  const isSearchingFolder = ref(false);

  function clearMatches() {
    pendingMatches.value = [];
    matchedFolderPath.value = null;
    existingSubdirs.value = [];
  }

  async function findMatchesInSameFolder(
    selectedFilePath: string,
    reselectedTrackId: string,
    allMissingTracks: ImportedMdeckTrack[]
  ): Promise<FolderTrackMatch[]> {
    const folderPath = getParentDir(selectedFilePath);
    if (!folderPath) return [];

    const candidates = allMissingTracks.filter((t) => t.id !== reselectedTrackId);
    if (candidates.length === 0) return [];

    isSearchingFolder.value = true;
    try {
      const rootEntries = await readDir(folderPath).catch(() => []);
      const foundSubdirNames = new Set<string>();

      // Check which missing-track directory names exist in the new location
      const wantedDirNames = new Set(
        candidates
          .map((t) => t.dirName?.trim().toLowerCase())
          .filter((n): n is string => Boolean(n))
      );

      const candidateFiles: ScannedFile[] = [];

      // Files in new location
      const directFiles = await collectFilesInDir(folderPath, undefined, 0, 0);
      candidateFiles.push(...directFiles);

      // Subdirectories in the new location
      for (const entry of rootEntries) {
        if (!entry.isDirectory || !entry.name) continue;
        const subLower = entry.name.toLowerCase();
        const subPath = await join(folderPath, entry.name);

        if (wantedDirNames.has(subLower)) {
          foundSubdirNames.add(entry.name);
        }

        const nestedFiles = await collectFilesInDir(subPath, entry.name, 1, 2);
        candidateFiles.push(...nestedFiles);
      }

      existingSubdirs.value = Array.from(foundSubdirNames);

      const matches: FolderTrackMatch[] = [];
      const claimedPaths = new Set<string>([selectedFilePath.toLowerCase()]);

      for (const track of candidates) {
        const expectedFull = getBaseName(track.filePath).toLowerCase();
        const expectedStem = stripExtension(track.name || expectedFull).toLowerCase();
        const trackDirLower = track.dirName?.trim().toLowerCase();

        // Prefer a file inside a matching subdirectory if the track belongs to one
        const matchedFile =
          candidateFiles.find(
            (f) =>
              !claimedPaths.has(f.fullPath.toLowerCase()) &&
              trackDirLower &&
              f.dirName?.toLowerCase() === trackDirLower &&
              (f.fullNameLower === expectedFull || f.stem === expectedStem)
          ) ??
          candidateFiles.find(
            (f) =>
              !claimedPaths.has(f.fullPath.toLowerCase()) &&
              (f.fullNameLower === expectedFull || f.stem === expectedStem)
          );

        if (matchedFile) {
          claimedPaths.add(matchedFile.fullPath.toLowerCase());
          matches.push({
            missingTrack: track,
            matchedPath: matchedFile.fullPath,
            matchedFileName: matchedFile.name,
            matchedDirName: matchedFile.dirName,
          });
        }
      }

      pendingMatches.value = matches;
      matchedFolderPath.value =
        matches.length > 0 || existingSubdirs.value.length > 0 ? folderPath : null;
      return matches;
    } catch {
      return [];
    } finally {
      isSearchingFolder.value = false;
    }
  }

  function consumeMatch(trackId: string) {
    pendingMatches.value = pendingMatches.value.filter(
      (m) => m.missingTrack.id !== trackId
    );
    if (pendingMatches.value.length === 0) {
      matchedFolderPath.value = null;
      existingSubdirs.value = [];
    }
  }

  return {
    pendingMatches,
    matchedFolderPath,
    existingSubdirs,
    isSearchingFolder,
    findMatchesInSameFolder,
    consumeMatch,
    clearMatches,
  };
}
