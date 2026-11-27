import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export interface StoredConfig {
  selectedPath: string | null;
  recentPaths: string[];
}

const EMPTY_CONFIG: StoredConfig = {
  selectedPath: null,
  recentPaths: [],
};

function cloneConfig(config: StoredConfig): StoredConfig {
  return {
    selectedPath: config.selectedPath,
    recentPaths: [...config.recentPaths],
  };
}

function uniquePaths(paths: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const candidate of paths) {
    const trimmed = candidate.trim();
    if (!trimmed) {
      continue;
    }
    const key = process.platform === "win32" ? trimmed.toLowerCase() : trimmed;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }

  return result.slice(0, 8);
}

function getDefaultConfigDirectory(): string {
  const appData =
    process.env.APPDATA ??
    process.env.XDG_CONFIG_HOME ??
    path.join(os.homedir(), ".config");
  return path.join(appData, "MiCamReplay");
}

export class ConfigStore {
  private activeDirectory: string;
  private readonly fallbackDirectory: string;
  private cachedConfig: StoredConfig | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(
    configDirectory = getDefaultConfigDirectory(),
    fallbackDirectory = path.join(process.cwd(), ".micam-data"),
  ) {
    this.activeDirectory = configDirectory;
    this.fallbackDirectory = fallbackDirectory;
  }

  async read(): Promise<StoredConfig> {
    if (this.cachedConfig) {
      return cloneConfig(this.cachedConfig);
    }

    const preferred = await this.readFromDirectory(this.activeDirectory);
    if (preferred) {
      this.cachedConfig = preferred;
      return cloneConfig(preferred);
    }

    if (
      path.resolve(this.activeDirectory) !==
      path.resolve(this.fallbackDirectory)
    ) {
      const fallback = await this.readFromDirectory(this.fallbackDirectory);
      if (fallback) {
        this.activeDirectory = this.fallbackDirectory;
        this.cachedConfig = fallback;
        return cloneConfig(fallback);
      }
    }

    this.cachedConfig = { ...EMPTY_CONFIG };
    return cloneConfig(this.cachedConfig);
  }

  private async readFromDirectory(
    directory: string,
  ): Promise<StoredConfig | null> {
    try {
      const raw = await readFile(path.join(directory, "config.json"), "utf8");
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        console.warn("MiCamReplay config is malformed:", error);
        return { ...EMPTY_CONFIG };
      }
      if (!parsed || typeof parsed !== "object") {
        return { ...EMPTY_CONFIG };
      }

      const candidate = parsed as {
        selectedPath?: unknown;
        recentPaths?: unknown;
      };
      const selectedPath =
        typeof candidate.selectedPath === "string" &&
        candidate.selectedPath.trim()
          ? candidate.selectedPath.trim()
          : null;
      const recentPaths = Array.isArray(candidate.recentPaths)
        ? uniquePaths(
            candidate.recentPaths.filter(
              (item): item is string => typeof item === "string",
            ),
          )
        : [];

      if (selectedPath && !recentPaths.includes(selectedPath)) {
        recentPaths.unshift(selectedPath);
      }

      return {
        selectedPath,
        recentPaths: uniquePaths(recentPaths),
      };
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      if (code !== "ENOENT" && code !== "EACCES" && code !== "EPERM") {
        console.warn("Unable to read MiCamReplay config:", error);
      }
      return null;
    }
  }

  async setSelectedPath(selectedPath: string): Promise<StoredConfig> {
    const current = await this.read();
    const next: StoredConfig = {
      selectedPath,
      recentPaths: uniquePaths([
        selectedPath,
        ...current.recentPaths.filter(
          (candidate) =>
            candidate.toLowerCase() !== selectedPath.toLowerCase(),
        ),
      ]),
    };

    await this.write(next);
    this.cachedConfig = next;
    return next;
  }

  private async write(config: StoredConfig): Promise<void> {
    const writeTo = async (directory: string) => {
      await mkdir(directory, { recursive: true });
      await writeFile(
        path.join(directory, "config.json"),
        `${JSON.stringify(config, null, 2)}\n`,
        "utf8",
      );
    };

    const operation = async () => {
      try {
        await writeTo(this.activeDirectory);
      } catch (error) {
        if (
          path.resolve(this.activeDirectory) ===
          path.resolve(this.fallbackDirectory)
        ) {
          throw error;
        }
        console.warn(
          `Unable to write MiCamReplay config in ${this.activeDirectory}; using ${this.fallbackDirectory}.`,
          error,
        );
        await writeTo(this.fallbackDirectory);
        this.activeDirectory = this.fallbackDirectory;
      }
    };

    const queued = this.writeQueue.then(operation, operation);
    this.writeQueue = queued.catch(() => undefined);
    await queued;
  }
}
