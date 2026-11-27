import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { FastifyInstance, FastifyReply } from "fastify";
import type {
  ApiErrorBody,
  BrowseResponse,
  DeviceHoursResponse,
  HourDetailResponse,
  LibraryResponse,
  SettingsResponse,
  SetLibraryPathRequest,
} from "../shared/contracts";
import { BrowseService } from "./browse/service";
import { ConfigStore } from "./config/store";
import { AppError, toErrorDetails } from "./errors";
import { LibraryService } from "./library/service";
import { parseByteRange } from "./media/range";

interface RouteDependencies {
  configStore: ConfigStore;
  libraryService: LibraryService;
  browseService: BrowseService;
}

async function getSelectedPath(configStore: ConfigStore): Promise<string> {
  const config = await configStore.read();
  if (!config.selectedPath) {
    throw new AppError(
      409,
      "LIBRARY_NOT_SELECTED",
      "请先选择小米录像文件夹。",
    );
  }
  return config.selectedPath;
}

function sendRangeNotSatisfiable(
  reply: FastifyReply,
  size: number,
): FastifyReply {
  return reply
    .code(416)
    .header("Content-Range", `bytes */${size}`)
    .send({
      error: {
        code: "RANGE_NOT_SATISFIABLE",
        message: "请求的视频范围无效。",
      },
    } satisfies ApiErrorBody);
}

export function registerRoutes(
  app: FastifyInstance,
  dependencies: RouteDependencies,
): void {
  const { configStore, libraryService, browseService } = dependencies;

  app.get("/api/health", async () => ({
    ok: true,
    version: "0.1.0",
  }));

  app.get("/api/settings", async (): Promise<SettingsResponse> => {
    const config = await configStore.read();
    let resolvedLibraryPath: string | null = null;

    if (config.selectedPath) {
      try {
        resolvedLibraryPath = (
          await libraryService.discover(config.selectedPath)
        ).resolvedLibraryPath;
      } catch {
        resolvedLibraryPath = null;
      }
    }

    return {
      selectedPath: config.selectedPath,
      resolvedLibraryPath,
      recentPaths: config.recentPaths,
    };
  });

  app.put<{ Body: SetLibraryPathRequest }>(
    "/api/settings/library",
    async (request): Promise<LibraryResponse> => {
      const selectedPath =
        typeof request.body?.path === "string" ? request.body.path.trim() : "";
      if (!selectedPath) {
        throw new AppError(
          400,
          "PATH_REQUIRED",
          "请输入或选择一个文件夹。",
        );
      }

      const library = await libraryService.discover(selectedPath);
      await configStore.setSelectedPath(library.selectedPath);
      return library;
    },
  );

  app.get("/api/library", async (): Promise<LibraryResponse> => {
    const selectedPath = await getSelectedPath(configStore);
    return libraryService.discover(selectedPath);
  });

  app.get<{ Params: { deviceId: string } }>(
    "/api/devices/:deviceId/hours",
    async (request): Promise<DeviceHoursResponse> => {
      const selectedPath = await getSelectedPath(configStore);
      return libraryService.getDeviceHours(
        selectedPath,
        request.params.deviceId,
      );
    },
  );

  app.get<{ Params: { deviceId: string; hourId: string } }>(
    "/api/devices/:deviceId/hours/:hourId",
    async (request): Promise<HourDetailResponse> => {
      const selectedPath = await getSelectedPath(configStore);
      return libraryService.getHourDetail(
        selectedPath,
        request.params.deviceId,
        request.params.hourId,
      );
    },
  );

  app.get<{ Querystring: { path?: string } }>(
    "/api/fs/browse",
    async (request): Promise<BrowseResponse> => {
      return browseService.browse(request.query.path);
    },
  );

  const mediaOptions = {
    schema: {
      params: {
        type: "object",
        required: ["deviceId", "hourId", "fileName"],
        properties: {
          deviceId: { type: "string" },
          hourId: { type: "string" },
          fileName: { type: "string" },
        },
      },
    },
  } as const;

  app.route<{
    Params: { deviceId: string; hourId: string; fileName: string };
  }>({
    method: ["GET", "HEAD"],
    url: "/api/media/:deviceId/:hourId/:fileName",
    ...mediaOptions,
    handler: async (request, reply) => {
      const selectedPath = await getSelectedPath(configStore);
      const media = await libraryService.getMediaPath(
        selectedPath,
        request.params.deviceId,
        request.params.hourId,
        request.params.fileName,
      );

      let fileStat;
      try {
        fileStat = await stat(media.filePath);
      } catch (error) {
        throw new AppError(
          404,
          "FILE_NOT_FOUND",
          "录像文件不存在或暂时无法访问。",
          toErrorDetails(error),
        );
      }

      const size = fileStat.size;
      const parsedRange = parseByteRange(request.headers.range, size);
      if (parsedRange.kind === "invalid") {
        return sendRangeNotSatisfiable(reply, size);
      }

      const isRange = parsedRange.kind === "range";
      const start = isRange ? parsedRange.start : 0;
      const end = isRange ? parsedRange.end : Math.max(0, size - 1);
      const contentLength = size === 0 ? 0 : end - start + 1;

      reply
        .code(isRange ? 206 : 200)
        .header("Accept-Ranges", "bytes")
        .header("Content-Type", "video/mp4")
        .header("Content-Length", contentLength)
        .header("Cache-Control", "private, max-age=3600")
        .header("Last-Modified", fileStat.mtime.toUTCString())
        .header(
          "Content-Disposition",
          `inline; filename="${media.fileName.replaceAll('"', "")}"`,
        );

      if (isRange) {
        reply.header("Content-Range", `bytes ${start}-${end}/${size}`);
      }

      if (request.method === "HEAD" || size === 0) {
        return reply.send();
      }

      const stream = createReadStream(media.filePath, { start, end });
      stream.on("error", (error) => {
        request.log.error({ error }, "Unable to stream recording");
      });
      return reply.send(stream);
    },
  });
}
