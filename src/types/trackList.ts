import type { Track } from "../types";

export interface TrackEntry {
  kind: "track";
  track: Track;
  queueIndex: number;
  order: number;
}

export interface DirectoryEntry {
  kind: "directory";
  dirPath: string;
  dirName: string;
  items: TrackEntry[];
  order: number;
}

export type RenderEntry = TrackEntry | DirectoryEntry;

export interface NumberedTrackEntry {
  kind: "track";
  track: Track;
  queueIndex: number;
  order: number;
  displayNumber: number;
}

export interface NumberedDirectoryEntry {
  kind: "directory";
  dirPath: string;
  dirName: string;
  items: NumberedTrackEntry[];
  order: number;
}

export type NumberedRenderEntry = NumberedTrackEntry | NumberedDirectoryEntry;

export interface TargetDirectory {
  dirPath: string;
  dirName: string;
}

export interface DirDropSlot {
  targetId: string;
  targetKind: "track" | "directory";
  placeAfter: boolean;
}
