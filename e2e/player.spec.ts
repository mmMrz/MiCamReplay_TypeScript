import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const fixtureCandidates = [
  process.env.MICAM_REPLAY_TEST_LIBRARY?.trim(),
  path.resolve(process.cwd(), ".."),
].filter((candidate): candidate is string => Boolean(candidate));

const testLibraryPath =
  fixtureCandidates.find((candidate) => {
    const nestedSample = path.join(
      candidate,
      "xiaomi_camera_videos",
      "78DF72155FC9",
      "2026091500",
    );
    const directSample = path.join(
      candidate,
      "78DF72155FC9",
      "2026091500",
    );
    return existsSync(nestedSample) || existsSync(directSample);
  }) ?? null;

test.beforeAll(async ({ request }) => {
  if (!testLibraryPath) {
    return;
  }
  const response = await request.put("/api/settings/library", {
    data: { path: testLibraryPath },
  });
  expect(response.ok()).toBeTruthy();

  const rangeResponse = await request.get(
    "/api/media/78DF72155FC9/2026091500/00M50S_1789401650.mp4",
    {
      headers: { Range: "bytes=0-99" },
    },
  );
  expect(rangeResponse.status()).toBe(206);
  expect(rangeResponse.headers()["content-range"]).toBe(
    "bytes 0-99/12098136",
  );
  expect((await rangeResponse.body()).byteLength).toBe(100);
});

test("loads the real archive, plays video, jumps, and scrubs", async ({
  page,
}, testInfo) => {
  test.skip(
    !testLibraryPath,
    "Set MICAM_REPLAY_TEST_LIBRARY to a compatible sample library.",
  );
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "Desktop interaction test",
  );

  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      consoleErrors.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });

  await page.goto("/");
  await expect(page.getByText("MiCam Replay")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "2026年9月15日" }),
  ).toBeVisible();
  const monthGroup = page.locator(".month-group__header").first();
  await expect(monthGroup).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("button", {
      name: "2026年9月15日，6 个小时录像",
    }),
  ).toBeVisible();
  await monthGroup.click();
  await expect(monthGroup).toHaveAttribute("aria-expanded", "false");
  await monthGroup.click();
  await expect(monthGroup).toHaveAttribute("aria-expanded", "true");
  const dateGroup = page.locator(".day-panel__header");
  await expect(dateGroup).toHaveAttribute("aria-expanded", "true");
  await dateGroup.click();
  await expect(dateGroup).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.locator(".hour-scroll").getByRole("button", {
      name: "00:00 - 01:00",
    }),
  ).toBeHidden();
  await dateGroup.click();
  await expect(dateGroup).toHaveAttribute("aria-expanded", "true");
  await page
    .locator(".hour-scroll")
    .getByRole("button", { name: "00:00 - 01:00" })
    .click();
  await expect(page.getByText("59 段", { exact: true })).toBeVisible();

  const activeVideo = page.locator("video.video-stage__media--active");
  await expect(activeVideo).toBeVisible();
  const probeDecoder = async () => {
    if (
      (await page.getByText("当前浏览器无法解码 HEVC").count()) > 0
    ) {
      return "unsupported";
    }
    const width = await activeVideo.evaluate(
      (video) => (video as HTMLVideoElement).videoWidth,
    );
    return width > 0 ? "supported" : "pending";
  };
  await expect
    .poll(
      probeDecoder,
      { timeout: 20_000 },
    )
    .not.toBe("pending");
  const decoderState = await probeDecoder();

  if (decoderState === "unsupported") {
    testInfo.annotations.push({
      type: "environment",
      description:
        "Sample is HEVC and this Chrome/Windows environment has no HEVC decoder.",
    });
    await expect(
      page.getByText("当前浏览器无法解码 HEVC"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "继续播放" }),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "目录", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "选择小米录像目录" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "关闭目录选择" }).click();

    expect(consoleErrors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath("desktop-hevc-diagnostic.png"),
      fullPage: true,
    });
    return;
  }

  await expect
    .poll(
      () =>
        activeVideo.evaluate((video) => {
          const element = video as HTMLVideoElement;
          return {
            duration: Number.isFinite(element.duration)
              ? Math.round(element.duration)
              : 0,
            readyState: element.readyState,
            error: element.error?.code ?? 0,
          };
        }),
      { timeout: 20_000 },
    )
    .toMatchObject({
      duration: 60,
      readyState: 4,
      error: 0,
    });

  const videoBox = await activeVideo.boundingBox();
  expect(videoBox).not.toBeNull();
  if (videoBox) {
    expect(videoBox.width / videoBox.height).toBeCloseTo(16 / 9, 1);
  }

  const renderedFrame = await activeVideo.evaluate(async (video) => {
    const element = video as HTMLVideoElement;
    if (Math.abs(element.currentTime - 30) > 2) {
      element.currentTime = 30;
      await new Promise<void>((resolve) => {
        element.addEventListener("seeked", () => resolve(), { once: true });
      });
    }
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 45;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return { visibleRatio: 0, distinctColors: 0 };
    }
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let visiblePixels = 0;
    const colors = new Set<string>();
    for (let index = 0; index < data.length; index += 4) {
      const red = data[index] ?? 0;
      const green = data[index + 1] ?? 0;
      const blue = data[index + 2] ?? 0;
      const alpha = data[index + 3] ?? 0;
      if (alpha > 0 && red + green + blue > 42) {
        visiblePixels += 1;
      }
      colors.add(`${red >> 4}-${green >> 4}-${blue >> 4}`);
    }
    return {
      visibleRatio: visiblePixels / (canvas.width * canvas.height),
      distinctColors: colors.size,
    };
  });
  expect(renderedFrame.visibleRatio).toBeGreaterThan(0.05);
  expect(renderedFrame.distinctColors).toBeGreaterThan(4);

  await page.getByRole("button", { name: "播放", exact: true }).click();
  await expect
    .poll(
      () =>
        activeVideo.evaluate(
          (video) => !(video as HTMLVideoElement).paused,
        ),
      { timeout: 12_000 },
    )
    .toBe(true);
  await expect
    .poll(
      () =>
        activeVideo.evaluate(
          (video) => (video as HTMLVideoElement).currentTime,
        ),
      { timeout: 12_000 },
    )
    .toBeGreaterThan(0.5);

  await activeVideo.evaluate(async (video) => {
    const element = video as HTMLVideoElement;
    element.currentTime = Math.max(0, element.duration - 0.35);
    await element.play();
  });
  await expect
    .poll(() => activeVideo.getAttribute("src"), { timeout: 15_000 })
    .toContain("01M58S_1789401718.mp4");

  const timeInput = page.getByPlaceholder("跳转 00:42:10");
  await timeInput.fill("00:42:40");
  await page.getByRole("button", { name: "跳转", exact: true }).click();
  await expect
    .poll(() => page.locator(".video-stage__status").innerText(), {
      timeout: 20_000,
    })
    .toMatch(/2026-09-15 00:42:4[0-3]/);

  const timeline = page.getByRole("slider", { name: "录像时间轴" });
  const box = await timeline.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.68, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
  }

  await expect(page.locator(".player-error")).toHaveCount(0);
  await expect(page.getByText("本地直读")).toBeVisible();

  await page.getByRole("button", { name: "目录", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "选择小米录像目录" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭目录选择" }).click();
  await expect(
    page.getByRole("heading", { name: "选择小米录像目录" }),
  ).toBeHidden();

  expect(consoleErrors).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath("desktop-player.png"),
    fullPage: true,
  });
});

test("keeps the layout usable on a narrow touch viewport", async ({
  page,
}, testInfo) => {
  test.skip(
    !testLibraryPath,
    "Set MICAM_REPLAY_TEST_LIBRARY to a compatible sample library.",
  );
  test.skip(
    testInfo.project.name !== "mobile-chrome",
    "Narrow viewport test",
  );

  await page.goto("/");
  await expect(page.getByText("MiCam Replay")).toBeVisible();
  await expect(page.locator(".player-shell")).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(
    dimensions.viewport + 1,
  );

  await page.getByRole("button", { name: "目录", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "选择小米录像目录" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭目录选择" }).click();

  await page.screenshot({
    path: testInfo.outputPath("mobile-player.png"),
    fullPage: true,
  });
});

test("selects the archive folder through the browser dialog", async ({
  page,
}, testInfo) => {
  test.skip(
    !testLibraryPath,
    "Set MICAM_REPLAY_TEST_LIBRARY to a compatible sample library.",
  );
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "Desktop folder selection test",
  );

  await page.goto("/");
  await page.getByRole("button", { name: "目录", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "选择小米录像目录" }),
  ).toBeVisible();

  await page
    .getByLabel("文件夹路径")
    .fill(testLibraryPath!);
  await page.getByRole("button", { name: "前往", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /78DF72155FC9/ }),
  ).toBeVisible();

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/settings/library") &&
      response.request().method() === "PUT",
  );
  await page
    .getByRole("button", { name: "使用此文件夹", exact: true })
    .click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "选择小米录像目录" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "2026年9月15日" }),
  ).toBeVisible();
});
