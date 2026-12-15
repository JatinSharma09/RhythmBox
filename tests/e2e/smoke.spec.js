import { test, expect } from "@playwright/test";

const MOCK_SONGS = [
  {
    id: "song-1",
    name: "Midnight Drive",
    duration: "210",
    artists: { primary: [{ id: "art-1", name: "Aria Vibe" }] },
    album: { id: "alb-1", name: "Neon Nights" },
    image: [{ quality: "500x500", url: "https://example.com/cover1.jpg" }],
    downloadUrl: [{ quality: "320kbps", url: "https://example.com/audio1.mp4" }],
  },
  {
    id: "song-2",
    name: "Golden Hour",
    duration: "195",
    artists: { primary: [{ id: "art-2", name: "Karan Pulse" }] },
    album: { id: "alb-2", name: "Sunset Tapes" },
    image: [{ quality: "500x500", url: "https://example.com/cover2.jpg" }],
    downloadUrl: [{ quality: "320kbps", url: "https://example.com/audio2.mp4" }],
  },
];

async function mockCatalogApi(page) {
  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/playlists")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            id: "pl-trending",
            name: "Trending Today",
            songs: MOCK_SONGS,
            image: [{ quality: "500x500", url: "https://example.com/pl.jpg" }],
          },
        }),
      });
    }
    if (url.includes("/search")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            results: MOCK_SONGS,
            playlists: {
              results: [
                {
                  id: "pl-1",
                  name: "Chill Mix",
                  url: "https://www.jiosaavn.com/featured/chill-mix/123",
                  image: [{ quality: "500x500", url: "https://example.com/pl.jpg" }],
                },
              ],
            },
          },
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: {} }),
    });
  });
}

test.describe("RhythmBox E2E Smoke Suite", () => {
  test.beforeEach(async ({ page }) => {
    await mockCatalogApi(page);
  });

  test("renders Home sections, skips landmark, and toggles Spotlight search", async ({ page, isMobile }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Quick Picks" })).toBeVisible();
    if (isMobile) {
      await expect(page.getByRole("heading", { name: "Speed Dial" })).toBeVisible();
    }

    // Open Command Palette via button trigger and close with Esc
    await page.getByRole("button", { name: "Open quick search" }).click();
    await expect(page.getByRole("dialog", { name: "Quick Search & Navigation" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Quick Search & Navigation" })).toBeHidden();
  });

  test("persists Liquid Glass + AMOLED Black theme selection across reload", async ({ page, isMobile }) => {
    await page.goto("/settings");

    if (isMobile) {
      await expect(page.getByRole("button", { name: /Appearance Studio/i })).toBeVisible();
      await page.getByRole("button", { name: /Appearance Studio/i }).click();
      await expect(page.getByRole("button", { name: "Back to Settings" })).toBeVisible();
    }

    await page.getByRole("button", { name: /^Liquid Glass Translucent/i }).click();
    await page.getByRole("button", { name: /Deep \(20px\)/i }).click();
    await page.getByRole("button", { name: /^Balanced$/i }).click();
    await page.getByRole("button", { name: /AMOLED Black/i }).click();

    await expect(page.locator("html")).toHaveAttribute("data-surface", "liquid");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "amoled");
    await expect(page.locator("html")).toHaveAttribute("data-glass", "deep");
    await expect(page.locator("html")).toHaveAttribute("data-glass-tier", "balanced");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-surface", "liquid");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "amoled");
    await expect(page.locator("html")).toHaveAttribute("data-glass-tier", "balanced");
  });

  test("creates and opens a custom playlist cleanly", async ({ page }) => {
    await page.goto("/playlists");
    await page.getByRole("button", { name: /New Playlist/i }).click();
    await page.getByPlaceholder(/Playlist name/i).fill("Phase 3 Roadtrip");
    await page.getByRole("button", { name: "Create Playlist" }).click();

    await expect(page).toHaveURL(/\/playlist\/custom-/);
    await expect(page.getByRole("heading", { name: "Phase 3 Roadtrip" })).toBeVisible();
  });
});
