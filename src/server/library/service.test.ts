import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LibraryService } from "./service";

const temporaryPaths: string[] = [];

async function makeTemporaryLibrary(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "micam-replay-"));
  temporaryPaths.push(root);
  const hourPath = path.join(root, "78DF72155FC9", "2026091500");
  await mkdir(hourPath, { recursive: true });
  await writeFile(
    path.join(hourPath, "00M50S_1789401650.mp4"),
    Buffer.from("fake-mp4"),
  );
  return root;
}

afterEach(async () => {
  await Promise.all(
    temporaryPaths.splice(0).map((candidate) =>
      rm(candidate, { recursive: true, force: true }),
    ),
  );
});

describe("LibraryService", () => {
  it("discovers a parent directory containing xiaomi_camera_videos", async () => {
    const parent = await makeTemporaryLibrary();
    const libraryRoot = path.join(parent, "xiaomi_camera_videos");
    const nestedDevice = path.join(libraryRoot, "78DF72155FC9", "2026091500");
    await mkdir(nestedDevice, { recursive: true });
    await writeFile(
      path.join(nestedDevice, "01M00S_1789401660.mp4"),
      Buffer.from("fake-mp4"),
    );

    const response = await new LibraryService().discover(parent);
    expect(response.resolvedLibraryPath).toBe(libraryRoot);
    expect(response.devices).toHaveLength(1);
    expect(response.devices[0]?.id).toBe("78DF72155FC9");
  });

  it("falls back to a valid selected root when a nested library is empty", async () => {
    const root = await makeTemporaryLibrary();
    await mkdir(path.join(root, "xiaomi_camera_videos"), {
      recursive: true,
    });

    const response = await new LibraryService().discover(root);
    expect(response.resolvedLibraryPath).toBe(root);
    expect(response.devices[0]?.id).toBe("78DF72155FC9");
  });

  it("loads valid clips and reports invalid MP4 names", async () => {
    const root = await makeTemporaryLibrary();
    const hourPath = path.join(root, "78DF72155FC9", "2026091500");
    await writeFile(
      path.join(hourPath, "broken.mp4"),
      Buffer.from("broken"),
    );

    const service = new LibraryService();
    const response = await service.getHourDetail(
      root,
      "78DF72155FC9",
      "2026091500",
    );
    expect(response.clips).toHaveLength(1);
    expect(response.clips[0]?.fileName).toBe("00M50S_1789401650.mp4");
    expect(response.invalidFiles).toEqual(["broken.mp4"]);

    const media = await service.getMediaPath(
      root,
      "78DF72155FC9",
      "2026091500",
      "00M50S_1789401650.mp4",
    );
    expect(media.sizeBytes).toBe(Buffer.byteLength("fake-mp4"));
  });
});
