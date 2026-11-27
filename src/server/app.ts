import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyServerOptions,
} from "fastify";
import type { ApiErrorBody } from "../shared/contracts";
import { BrowseService } from "./browse/service";
import { ConfigStore } from "./config/store";
import { AppError } from "./errors";
import { LibraryService } from "./library/service";
import { registerRoutes } from "./routes";

export interface BuildAppOptions {
  configDirectory?: string;
  staticRoot?: string;
  logger?: FastifyServerOptions["logger"];
}

async function pathExists(candidatePath: string): Promise<boolean> {
  try {
    await access(candidatePath);
    return true;
  } catch {
    return false;
  }
}

const STATIC_CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

async function sendStaticFile(
  staticRoot: string,
  pathname: string,
  reply: FastifyReply,
): Promise<boolean> {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    void reply.code(400).send("Invalid URL");
    return true;
  }

  if (
    decodedPath.includes("\0") ||
    decodedPath.includes("\\")
  ) {
    void reply.code(400).send("Invalid URL");
    return true;
  }

  const relativePath =
    decodedPath === "/" || decodedPath.endsWith("/")
      ? "index.html"
      : decodedPath.replace(/^\/+/, "");
  const resolvedRoot = path.resolve(staticRoot);
  const filePath = path.resolve(resolvedRoot, relativePath);
  if (
    filePath === resolvedRoot ||
    !filePath.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    void reply.code(400).send("Invalid URL");
    return true;
  }

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return false;
  }
  if (!fileStat.isFile()) {
    return false;
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = STATIC_CONTENT_TYPES[extension];
  if (!contentType) {
    return false;
  }

  const isHtml = extension === ".html";
  reply
    .code(200)
    .type(contentType)
    .header("Content-Length", fileStat.size)
    .header(
      "Cache-Control",
      isHtml
        ? "no-cache"
        : "public, max-age=31536000, immutable",
    );

  if (reply.request.method === "HEAD") {
    void reply.send();
    return true;
  }

  const file = await readFile(filePath);
  void reply.send(file);
  return true;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? true,
    bodyLimit: 1024 * 1024,
  });
  const configStore = new ConfigStore(options.configDirectory);
  const libraryService = new LibraryService();
  const browseService = new BrowseService();

  registerRoutes(app, { configStore, libraryService, browseService });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      const body: ApiErrorBody = {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      };
      return reply.code(error.statusCode).send(body);
    }

    request.log.error({ error }, "Unhandled request error");
    const errorDetails =
      error instanceof Error ? error.message : String(error);
    return reply.code(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message: "服务处理请求时发生错误。",
        details: errorDetails,
      },
    } satisfies ApiErrorBody);
  });

  const staticRoot =
    options.staticRoot ?? path.resolve(process.cwd(), "dist/web");
  const indexPath = path.join(staticRoot, "index.html");
  const hasStaticBuild = await pathExists(indexPath);

  app.setNotFoundHandler(async (request, reply) => {
    if (request.url.startsWith("/api/")) {
      return reply.code(404).send({
        error: {
          code: "NOT_FOUND",
          message: "接口不存在。",
        },
      } satisfies ApiErrorBody);
    }

    if (
      hasStaticBuild &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const pathname =
        request.raw.url?.split("?", 1)[0]?.split("#", 1)[0] ?? "/";
      if (await sendStaticFile(staticRoot, pathname, reply)) {
        return reply;
      }
      if (path.extname(pathname)) {
        return reply.code(404).send("Not found");
      }

      const html = await readFile(indexPath);
      return reply
        .code(200)
        .type("text/html; charset=utf-8")
        .header("Cache-Control", "no-cache")
        .send(request.method === "HEAD" ? undefined : html);
    }

    return reply.code(404).send("Not found");
  });

  return app;
}
