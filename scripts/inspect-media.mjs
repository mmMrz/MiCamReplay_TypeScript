import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL ?? "chrome",
  headless: process.env.HEADED !== "1",
  args: [
    "--enable-features=PlatformHEVCDecoderSupport",
    "--use-angle=d3d11",
    "--enable-gpu",
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });

try {
  await page.goto("http://127.0.0.1:4173");
  await page
    .locator(".hour-scroll")
    .getByRole("button", { name: "00:00 - 01:00" })
    .click();

  const video = page.locator("video.video-stage__media--active");
  await video.waitFor({ state: "visible" });
  await page.waitForFunction(
    () => {
      const element = document.querySelector(
        "video.video-stage__media--active",
      );
      return element instanceof HTMLVideoElement && element.readyState >= 3;
    },
    undefined,
    { timeout: 20_000 },
  );

  const stats = await video.evaluate(async (candidate) => {
    const element = candidate;
    element.currentTime = 30;
    await new Promise((resolve) => {
      element.addEventListener("seeked", resolve, { once: true });
    });
    await new Promise((resolve) => setTimeout(resolve, 500));

    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Map();
    let maxChannel = 0;
    for (let index = 0; index < data.length; index += 4) {
      const red = data[index];
      const green = data[index + 1];
      const blue = data[index + 2];
      maxChannel = Math.max(maxChannel, red, green, blue);
      const key = `${red},${green},${blue}`;
      colors.set(key, (colors.get(key) ?? 0) + 1);
    }

    return {
      currentSrc: element.currentSrc,
      duration: element.duration,
      currentTime: element.currentTime,
      readyState: element.readyState,
      networkState: element.networkState,
      videoWidth: element.videoWidth,
      videoHeight: element.videoHeight,
      error: element.error?.message ?? null,
      maxChannel,
      uniqueColors: colors.size,
      mostCommon: [...colors.entries()].sort((a, b) => b[1] - a[1])[0],
      playbackQuality: element.getVideoPlaybackQuality(),
    };
  });

  console.log(JSON.stringify(stats, null, 2));
  await page.screenshot({
    path: "test-results/media-inspection.png",
    fullPage: true,
  });
} finally {
  await browser.close();
}
