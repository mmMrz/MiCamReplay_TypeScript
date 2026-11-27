import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "./store";

const temporaryPaths: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryPaths.splice(0).map((candidate) =>
      rm(candidate, { recursive: true, force: true }),
    ),
  );
});

describe("ConfigStore", () => {
  it("falls back to the local data directory when the preferred path is unwritable", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "micam-config-"));
    temporaryPaths.push(root);
    const blockedDirectory = path.join(root, "blocked");
    const fallbackDirectory = path.join(root, "fallback");
    await writeFile(blockedDirectory, "not-a-directory");

    const store = new ConfigStore(blockedDirectory, fallbackDirectory);
    await store.setSelectedPath("G:\\Projects\\MICamReplay_Agnes");

    const raw = await readFile(
      path.join(fallbackDirectory, "config.json"),
      "utf8",
    );
    expect(JSON.parse(raw)).toMatchObject({
      selectedPath: "G:\\Projects\\MICamReplay_Agnes",
    });
    expect(await store.read()).toMatchObject({
      selectedPath: "G:\\Projects\\MICamReplay_Agnes",
    });
  });
});
