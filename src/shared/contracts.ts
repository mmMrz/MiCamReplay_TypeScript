export const API_PREFIX = "/api";
export const NOMINAL_CLIP_DURATION_SECONDS = 60;
export const MAX_TIME_INPUT_LENGTH = 32;

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: string;
  };
}

export interface CameraDeviceSummary {
  id: string;
  name: string;
  hourCount: number;
  firstHourId: string | null;
  lastHourId: string | null;
}

export interface LibraryResponse {
  selectedPath: string;
  resolvedLibraryPath: string;
  devices: CameraDeviceSummary[];
}

export interface HourSummary {
  id: string;
  startEpoch: number;
  endEpoch: number;
}

export interface DeviceHoursResponse {
  deviceId: string;
  deviceName: string;
  hours: HourSummary[];
}

export interface ClipSummary {
  id: string;
  fileName: string;
  startEpoch: number;
  endEpoch: number;
  durationSeconds: number;
  sizeBytes: number;
  streamUrl: string;
  prefixOffsetSeconds: number;
  timestampOffsetSeconds: number;
}

export interface HourDetailResponse {
  deviceId: string;
  deviceName: string;
  hourId: string;
  startEpoch: number;
  endEpoch: number;
  clips: ClipSummary[];
  invalidFiles: string[];
  totalSizeBytes: number;
}

export interface SettingsResponse {
  selectedPath: string | null;
  resolvedLibraryPath: string | null;
  recentPaths: string[];
}

export type BrowseEntryKind =
  | "directory"
  | "library"
  | "device"
  | "hour";

export interface BrowseEntry {
  name: string;
  path: string;
  kind: BrowseEntryKind;
  isSymbolicLink: boolean;
}

export interface BrowseRoot {
  name: string;
  path: string;
  kind: "drive" | "home";
}

export interface BrowseResponse {
  path: string | null;
  parentPath: string | null;
  roots: BrowseRoot[];
  entries: BrowseEntry[];
  likelyLibrary: boolean;
}

export interface SetLibraryPathRequest {
  path: string;
}

export interface PlaybackRequest {
  epoch: number;
  autoplay: boolean;
  nonce: number;
}

export interface ClipResolution {
  clip: ClipSummary;
  seekEpoch: number;
  exact: boolean;
}
