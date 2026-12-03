import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type { CustomDirectory, ImportMdeckResult, Track } from "../types";

export interface ExportMdeckOptions {
  embedAudio: boolean;
  compress: boolean;
}

export function resolveTrackFilePath(track: Track): string {
  if (track.filePath) return track.filePath;
  try {
    const u = new URL(track.url);
    if (u.protocol === "asset:" || u.hostname === "asset.localhost") {
      return decodeURIComponent(u.pathname);
    }
  } catch {
    // Fallback if url is already a path
  }
  return track.url;
}

export function useMdeck() {
  async function exportMdeckWithDialog(
    tracks: Track[],
    directories: CustomDirectory[],
    options: ExportMdeckOptions
  ): Promise<boolean> {
    const filePath = await save({
      title: "Export Tracklist (.mdeck)",
      defaultPath: "playlist.mdeck",
      filters: [{ name: "MusicDeck Playlist", extensions: ["mdeck"] }],
    });

    if (!filePath) return false;

    const exportTracks = tracks.map((t, index) => ({
      id: t.id,
      name: t.name,
      filePath: resolveTrackFilePath(t),
      duration: t.duration,
      dirPath: t.dirPath ?? null,
      dirName: t.dirName ?? null,
      order: typeof t.order === "number" ? t.order : index,
    }));

    const exportDirs = directories.map((d, index) => ({
      id: d.id,
      name: d.name,
      path: d.path,
      order: typeof d.order === "number" ? d.order : index,
    }));

    await invoke("export_mdeck", {
      filePath,
      tracks: exportTracks,
      directories: exportDirs,
      embedAudio: options.embedAudio,
      compress: options.compress,
    });

    return true;
  }

  async function pickMdeckFile(): Promise<string | null> {
    const selected = await open({
      title: "Import Tracklist (.mdeck)",
      multiple: false,
      filters: [{ name: "MusicDeck Playlist", extensions: ["mdeck"] }],
    });

    if (!selected || Array.isArray(selected)) return null;
    return selected;
  }

  async function importMdeckFile(filePath: string): Promise<ImportMdeckResult> {
    return await invoke<ImportMdeckResult>("import_mdeck", { filePath });
  }

  return {
    exportMdeckWithDialog,
    pickMdeckFile,
    importMdeckFile,
  };
}
