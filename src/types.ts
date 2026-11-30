export interface Track {
  id: string;
  name: string;
  url: string;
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
