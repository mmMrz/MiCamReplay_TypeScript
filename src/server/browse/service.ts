import { access, readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type {
  BrowseEntry,
  BrowseEntryKind,
  BrowseResponse,
  BrowseRoot,
} from "../../shared/contracts";
import {
  isHourDirectoryName,
  isMacDirectoryName,
} from "../../shared/library-names";
import { AppError, toErrorDetails } from "../errors";

async function isDirectory(candidatePath: string): Promise<boolean> {
  try {
    return (await stat(candidatePath)).isDirectory();
  } catch {
    return false;
  }
}

async function listRoots(): Promise<BrowseRoot[]> {
  const roots: BrowseRoot[] = [
    {
      name: "用户目录",
      path: os.homedir(),
      kind: "home",
    },
  ];

  if (process.platform === "win32") {
    const driveCandidates = Array.from({ length: 26 }, (_, index) =>
      String.fromCharCode(65 + index),
    );
    const checks = await Promise.all(
      driveCandidates.map(async (letter) => {
        const drivePath = `${letter}:\\`;
        try {
          await access(drivePath);
          return {
            name: `${letter}: 盘`,
            path: drivePath,
            kind: "drive" as const,
          };
        } catch {
          return null;
        }
      }),
    );
    for (const root of checks) {
      if (root) {
        roots.push(root);
      }
    }
  } else {
    roots.push({
      name: "根目录",
      path: "/",
      kind: "drive",
    });
  }

  return roots;
}

function classifyEntry(name: string): BrowseEntryKind {
  if (name.toLowerCase() === "xiaomi_camera_videos") {
    return "library";
  }
  if (isMacDirectoryName(name)) {
    return "device";
  }
  if (isHourDirectoryName(name)) {
    return "hour";
  }
  return "directory";
}

function hasAnyLibrarySuggestion(names: readonly string[]): boolean {
  return names.some(
    (name) =>
      name.toLowerCase() === "xiaomi_camera_videos" ||
      isMacDirectoryName(name) ||
      isHourDirectoryName(name),
  );
}

export class BrowseService {
  private rootsPromise: Promise<BrowseRoot[]> | null = null;

  async browse(inputPath?: string): Promise<BrowseResponse> {
    const roots = await this.getRoots();
    if (!inputPath?.trim()) {
      return {
        path: null,
        parentPath: null,
        roots,
        entries: [],
        likelyLibrary: false,
      };
    }

    const directoryPath = path.resolve(inputPath.trim());
    if (!(await isDirectory(directoryPath))) {
      throw new AppError(
        404,
        "PATH_NOT_FOUND",
        "该文件夹不存在或无法访问。",
      );
    }

    try {
      const directoryEntries = await readdir(directoryPath, {
        withFileTypes: true,
      });
      const names = directoryEntries.map((entry) => entry.name);
      const entries: BrowseEntry[] = directoryEntries
        .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
        .map((entry) => ({
          name: entry.name,
          path: path.join(directoryPath, entry.name),
          kind: classifyEntry(entry.name),
          isSymbolicLink: entry.isSymbolicLink(),
        }))
        .sort((left, right) => {
          const priority = { library: 0, device: 1, hour: 2, directory: 3 };
          return (
            priority[left.kind] - priority[right.kind] ||
            left.name.localeCompare(right.name)
          );
        });

      const parsed = path.parse(directoryPath);
      const parentPath =
        path.resolve(directoryPath) === path.resolve(parsed.root)
          ? null
          : path.dirname(directoryPath);

      return {
        path: directoryPath,
        parentPath,
        roots,
        entries,
        likelyLibrary: hasAnyLibrarySuggestion(names),
      };
    } catch (error) {
      throw new AppError(
        400,
        "DIRECTORY_READ_FAILED",
        "无法读取该文件夹。",
        toErrorDetails(error),
      );
    }
  }

  private getRoots(): Promise<BrowseRoot[]> {
    this.rootsPromise ??= listRoots();
    return this.rootsPromise;
  }
}
