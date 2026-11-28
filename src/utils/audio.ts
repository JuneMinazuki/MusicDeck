import { readDir } from "@tauri-apps/plugin-fs";
import { join } from "@tauri-apps/api/path";

export const AUDIO_EXTENSIONS = [
  "mp3",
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

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || AUDIO_EXTENSION_REGEX.test(file.name);
}

export function isAudioPath(filePath: string): boolean {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXTENSION_SET.has(ext);
}

export async function collectAudioPaths(paths: string[]): Promise<string[]> {
  const collected: string[] = [];

  async function walk(targetPath: string) {
    try {
      const entries = await readDir(targetPath);
      for (const entry of entries) {
        const fullPath = await join(targetPath, entry.name);
        if (entry.isDirectory) {
          await walk(fullPath);
        } else if (entry.isFile && isAudioPath(fullPath)) {
          collected.push(fullPath);
        }
      }
    } catch {
      // Not a directory or unreadable; treat as a direct file path if it is audio
      if (isAudioPath(targetPath)) {
        collected.push(targetPath);
      }
    }
  }

  for (const p of paths) {
    await walk(p);
  }

  return collected;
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
