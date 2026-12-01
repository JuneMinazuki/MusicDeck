import { readDir } from "@tauri-apps/plugin-fs";
import { join } from "@tauri-apps/api/path";

export const AUDIO_EXTENSIONS = [
  "mp3",
  "mpeg",
  "mp2",
  "mpa",
  "wav",
  "ogg",
  "flac",
  "m4a",
  "aac",
  "opus",
  "webm",
  "wma",
] as const;

const AUDIO_EXTENSION_SET = new Set<string>(AUDIO_EXTENSIONS);
const AUDIO_EXTENSION_REGEX = new RegExp(`\\.(${AUDIO_EXTENSIONS.join("|")})$`, "i");

export interface GroupedAudioInput {
  filePath: string;
  dirPath?: string;
  dirName?: string;
}

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || AUDIO_EXTENSION_REGEX.test(file.name);
}

export function isAudioPath(filePath: string): boolean {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXTENSION_SET.has(ext);
}

function getBaseName(targetPath: string): string {
  const cleaned = targetPath.replace(/[/\\]+$/, "");
  return cleaned.split(/[/\\]/).pop() ?? cleaned;
}

export async function collectGroupedAudio(paths: string[]): Promise<GroupedAudioInput[]> {
  const byPath = new Map<string, GroupedAudioInput>();

  function record(item: GroupedAudioInput) {
    const key = item.filePath.replace(/[/\\]+$/, "").toLowerCase();
    const existing = byPath.get(key);
    if (!existing) {
      byPath.set(key, item);
    } else if (!existing.dirPath && item.dirPath) {
      byPath.set(key, item);
    }
  }

  async function walk(targetPath: string, rootDir?: { path: string; name: string }) {
    try {
      const entries = await readDir(targetPath);
      const group = rootDir ?? {
        path: targetPath,
        name: getBaseName(targetPath),
      };

      for (const entry of entries) {
        const fullPath = await join(targetPath, entry.name);
        if (entry.isDirectory) {
          await walk(fullPath, group);
        } else if (entry.isFile && isAudioPath(fullPath)) {
          record({
            filePath: fullPath,
            dirPath: group.path,
            dirName: group.name,
          });
        }
      }
    } catch {
      // Not a directory or unreadable; treat as a direct file path if it is audio
      if (isAudioPath(targetPath)) {
        record({
          filePath: targetPath,
          dirPath: rootDir?.path,
          dirName: rootDir?.name,
        });
      }
    }
  }

  for (const p of paths) {
    await walk(p);
  }

  return Array.from(byPath.values());
}

export async function collectAudioPaths(paths: string[]): Promise<string[]> {
  const grouped = await collectGroupedAudio(paths);
  return grouped.map((item) => item.filePath);
}

export function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "");
}

export function formatTime(seconds: number, fallback = "0:00"): string {
  if (!Number.isFinite(seconds) || seconds < 0) return fallback;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
