import { readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import type {
  CameraDeviceSummary,
  ClipSummary,
  DeviceHoursResponse,
  HourDetailResponse,
  HourSummary,
  LibraryResponse,
} from "../../shared/contracts";
import { API_PREFIX } from "../../shared/contracts";
import {
  isHourDirectoryName,
  isMacDirectoryName,
  parseRecordingFileName,
  recordingFileToClip,
} from "../../shared/library-names";
import { parseHourId } from "../../shared/time";
import { AppError, toErrorDetails } from "../errors";

const LOCATION_CACHE_TTL_MS = 60_000;

interface RawDeviceDirectory {
  name: string;
  fullPath: string;
}

interface LibraryLocation {
  selectedPath: string;
  resolvedLibraryPath: string;
  deviceDirectories: RawDeviceDirectory[];
}

interface CachedLibraryLocation {
  key: string;
  location: LibraryLocation;
  expiresAt: number;
}

interface MediaFileInfo {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  lastModified: string;
}

async function isDirectory(candidatePath: string): Promise<boolean> {
  try {
    return (await stat(candidatePath)).isDirectory();
  } catch {
    return false;
  }
}

async function listChildDirectories(
  directoryPath: string,
): Promise<Array<{ name: string; fullPath: string }>> {
  try {
    const entries = await readdir(directoryPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => ({
        name: entry.name,
        fullPath: path.join(directoryPath, entry.name),
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
  } catch (error) {
    throw new AppError(
      400,
      "DIRECTORY_READ_FAILED",
      "无法读取所选目录。",
      toErrorDetails(error),
    );
  }
}

async function hasHourDirectories(directoryPath: string): Promise<boolean> {
  const children = await listChildDirectories(directoryPath);
  return children.some((child) => isHourDirectoryName(child.name));
}

async function discoverDeviceDirectories(
  libraryPath: string,
): Promise<RawDeviceDirectory[]> {
  const children = await listChildDirectories(libraryPath);
  if (children.some((child) => isHourDirectoryName(child.name))) {
    return [
      {
        name: path.basename(libraryPath),
        fullPath: libraryPath,
      },
    ];
  }

  const validatedDevices: RawDeviceDirectory[] = [];
  for (const device of children.filter((child) =>
    isMacDirectoryName(child.name),
  )) {
    if (await hasHourDirectories(device.fullPath)) {
      validatedDevices.push(device);
    }
  }
  return validatedDevices;
}

async function resolveLibraryLocation(
  selectedPathInput: string,
): Promise<LibraryLocation> {
  const selectedPath = path.resolve(selectedPathInput.trim());
  if (!(await isDirectory(selectedPath))) {
    throw new AppError(
      404,
      "PATH_NOT_FOUND",
      "所选文件夹不存在或无法访问。",
    );
  }

  const nestedLibraryPath = path.join(selectedPath, "xiaomi_camera_videos");
  const candidateRoots = (await isDirectory(nestedLibraryPath))
    ? [nestedLibraryPath, selectedPath]
    : [selectedPath];

  for (const candidateRoot of candidateRoots) {
    const deviceDirectories =
      await discoverDeviceDirectories(candidateRoot);
    if (deviceDirectories.length > 0) {
      return {
        selectedPath,
        resolvedLibraryPath: candidateRoot,
        deviceDirectories,
      };
    }
  }

  throw new AppError(
    400,
    "LIBRARY_INVALID",
    "这里没有找到可识别的摄像头录像目录。",
    "请选择 xiaomi_camera_videos、包含它的目录，或直接选择设备目录。",
  );
}

async function getHourDirectories(
  devicePath: string,
): Promise<HourSummary[]> {
  const children = await listChildDirectories(devicePath);
  return children
    .filter((child) => isHourDirectoryName(child.name))
    .map((child) => {
      const startEpoch = parseHourId(child.name);
      if (startEpoch === null) {
        return null;
      }
      return {
        id: child.name,
        startEpoch,
        endEpoch: startEpoch + 3600,
      };
    })
    .filter((hour): hour is HourSummary => hour !== null)
    .sort((left, right) => left.startEpoch - right.startEpoch);
}

function createStreamUrl(
  deviceId: string,
  hourId: string,
  fileName: string,
): string {
  return `${API_PREFIX}/media/${encodeURIComponent(deviceId)}/${encodeURIComponent(hourId)}/${encodeURIComponent(fileName)}`;
}

export class LibraryService {
  private locationCache: CachedLibraryLocation | null = null;

  async discover(selectedPath: string): Promise<LibraryResponse> {
    const location = await this.getLocation(selectedPath, true);
    const devices = (
      await Promise.all(
        location.deviceDirectories.map(async (device) => {
          const hours = await getHourDirectories(device.fullPath);
          if (hours.length === 0) {
            return null;
          }
          return {
            id: device.name,
            name: device.name,
            hourCount: hours.length,
          } satisfies CameraDeviceSummary;
        }),
      )
    ).filter((device): device is CameraDeviceSummary => device !== null);

    return {
      selectedPath: location.selectedPath,
      resolvedLibraryPath: location.resolvedLibraryPath,
      devices,
    };
  }

  async getDeviceHours(
    selectedPath: string,
    deviceId: string,
  ): Promise<DeviceHoursResponse> {
    const device = await this.getDevice(selectedPath, deviceId);
    return {
      deviceId: device.name,
      deviceName: device.name,
      hours: await getHourDirectories(device.fullPath),
    };
  }

  async getHourDetail(
    selectedPath: string,
    deviceId: string,
    hourId: string,
  ): Promise<HourDetailResponse> {
    const hourStartEpoch = parseHourId(hourId);
    if (hourStartEpoch === null) {
      throw new AppError(400, "HOUR_INVALID", "录像小时格式不正确。");
    }

    const device = await this.getDevice(selectedPath, deviceId);
    const hourPath = path.join(device.fullPath, hourId);
    if (!(await isDirectory(hourPath))) {
      throw new AppError(404, "HOUR_NOT_FOUND", "没有找到这一小时的录像。");
    }

    const files = await readdir(hourPath, { withFileTypes: true });
    const clips: ClipSummary[] = [];
    const invalidFiles: string[] = [];
    let totalSizeBytes = 0;

    for (const file of files) {
      if (!file.isFile() || path.extname(file.name).toLowerCase() !== ".mp4") {
        continue;
      }

      const parsed = parseRecordingFileName(file.name);
      if (!parsed) {
        invalidFiles.push(file.name);
        continue;
      }

      try {
        const fileStat = await stat(path.join(hourPath, file.name));
        totalSizeBytes += fileStat.size;
        clips.push(
          recordingFileToClip(
            parsed,
            fileStat.size,
            createStreamUrl(device.name, hourId, file.name),
          ),
        );
      } catch {
        invalidFiles.push(file.name);
      }
    }

    clips.sort(
      (left, right) =>
        left.startEpoch - right.startEpoch ||
        left.fileName.localeCompare(right.fileName),
    );

    return {
      deviceId: device.name,
      deviceName: device.name,
      hourId,
      startEpoch: hourStartEpoch,
      endEpoch: hourStartEpoch + 3600,
      clips,
      invalidFiles: invalidFiles.sort((left, right) =>
        left.localeCompare(right),
      ),
      totalSizeBytes,
    };
  }

  async getMediaPath(
    selectedPath: string,
    deviceId: string,
    hourId: string,
    fileName: string,
  ): Promise<MediaFileInfo> {
    if (parseHourId(hourId) === null) {
      throw new AppError(400, "HOUR_INVALID", "录像小时格式不正确。");
    }
    if (!parseRecordingFileName(fileName)) {
      throw new AppError(400, "FILE_INVALID", "录像文件名格式不正确。");
    }

    const device = await this.getDevice(selectedPath, deviceId);
    const hourPath = path.join(device.fullPath, hourId);
    const requestedFilePath = path.resolve(hourPath, fileName);
    if (path.dirname(requestedFilePath) !== path.resolve(hourPath)) {
      throw new AppError(400, "PATH_INVALID", "录像路径不合法。");
    }

    try {
      const resolvedHourPath = await realpath(hourPath);
      const resolvedFilePath = await realpath(requestedFilePath);
      const fileStat = await stat(resolvedFilePath);
      if (
        path.dirname(resolvedFilePath) !== resolvedHourPath ||
        !fileStat.isFile()
      ) {
        throw new AppError(400, "PATH_INVALID", "录像路径不合法。");
      }
      return {
        filePath: resolvedFilePath,
        fileName,
        sizeBytes: fileStat.size,
        lastModified: fileStat.mtime.toUTCString(),
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        404,
        "FILE_NOT_FOUND",
        "录像文件不存在或暂时无法访问。",
      );
    }
  }

  private async getDevice(
    selectedPath: string,
    deviceId: string,
  ): Promise<RawDeviceDirectory> {
    const location = await this.getLocation(selectedPath);
    const device = location.deviceDirectories.find(
      (candidate) => candidate.name === deviceId,
    );
    if (!device) {
      throw new AppError(404, "DEVICE_NOT_FOUND", "没有找到这台摄像头。");
    }
    return device;
  }

  private async getLocation(
    selectedPath: string,
    forceRefresh = false,
  ): Promise<LibraryLocation> {
    const key = path.resolve(selectedPath.trim());
    const now = Date.now();
    if (
      !forceRefresh &&
      this.locationCache?.key === key &&
      this.locationCache.expiresAt > now
    ) {
      return this.locationCache.location;
    }

    const location = await resolveLibraryLocation(selectedPath);
    this.locationCache = {
      key,
      location,
      expiresAt: now + LOCATION_CACHE_TTL_MS,
    };
    return location;
  }
}
