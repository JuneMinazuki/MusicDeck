export interface Track {
  id: string;
  name: string;
  url: string;
  filePath?: string;
  duration: number;
  dirPath?: string;
  dirName?: string;
  order?: number;
}

export interface CustomDirectory {
  id: string;
  name: string;
  path: string;
  order?: number;
}

export type RepeatMode = "off" | "all" | "one";

export type MdeckImportMode = "replace" | "merge";

export interface ImportedMdeckTrack {
  id: string;
  name: string;
  filePath: string;
  duration: number;
  dirPath?: string;
  dirName?: string;
  order?: number;
  missing: boolean;
}

export interface ImportMdeckResult {
  directories: CustomDirectory[];
  tracks: ImportedMdeckTrack[];
}
