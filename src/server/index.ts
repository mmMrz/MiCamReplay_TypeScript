import { buildApp } from "./app";

const host = process.env.MICAM_REPLAY_HOST ?? "127.0.0.1";
const parsedPort = Number(process.env.MICAM_REPLAY_PORT ?? "4173");
const port = Number.isInteger(parsedPort) ? parsedPort : 4173;

const app = await buildApp({
  ...(process.env.MICAM_REPLAY_CONFIG_DIR
    ? { configDirectory: process.env.MICAM_REPLAY_CONFIG_DIR }
    : {}),
});

try {
  await app.listen({ host, port });
  console.log(`MiCam Replay server: http://${host}:${port}`);
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
