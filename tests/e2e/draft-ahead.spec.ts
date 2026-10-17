import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  buildCat,
  CAT_1,
  deleteCat,
  draftSaved,
  draftOnDisk,
  FAKE_DESCRIPTION,
  frame,
  publishCat,
  publishedOnDisk,
  removeSeeded,
  runAxe,
  seedCats,
  signIn,
  openTile,
  upload,
} from "./_lib";

// Feature 003, the topbar (contracts/topbar-menu-card.md; quickstart): a published cat
// whose draft has moved on says `Republish` with a clay dot within two seconds of the
// save (SC-001), at 1440 and at 390; undo puts `Published` back; the menu opens with the
// reason and republishing brings the label back without a reload (SC-002); a draft cat and
// an archived one never say `Republish`; axe is clean in both states (SC-007). The last
// test is the 360 / 375 / 390 px layout ladder (FR-018, SC-006; research R6).

/** SC-001: the label follows the save by at most this long. */
const WITHIN_TWO_SECONDS = { timeout: 2000 };

/** The bar's publish control, whichever bar (desktop or phone) is on screen. */
function trigger(page: Page, name: string): Locator {
  return page.locator("header").getByRole("button", { name, exact: true });
}

/** The trigger's dot: its first child, 6px, `aria-hidden`. */
function dot(button: Locator): Locator {
  return button.locator("span[aria-hidden='true']").first();
}

/** Types one more character into the bio and waits until the draft on disk holds it. */
async function editBio(page: Page, id: string, mark: string): Promise<void> {
  const bio = frame(page, /^BIO/).getByRole("textbox", { name: "Bio" });
  await bio.click();
  await bio.pressSequentially(mark);
  await expect
    .poll(async () => (await draftOnDisk(id)).raw.includes(mark), { timeout: 10_000 })
    .toBe(true);
}

/** The blocks' ids in the draft on disk, in order. */
async function blockIds(id: string): Promise<string[]> {
  return (await draftOnDisk(id)).doc.blocks.map((block) => block.id);
}

/** Moves the bio one step and waits until the draft on disk has the new order. */
async function moveBio(page: Page, id: string, direction: "Move up" | "Move down"): Promise<void> {
  const before = (await blockIds(id)).join();
  await frame(page, /^BIO/).getByRole("button", { name: direction }).click();
  await expect.poll(async () => (await blockIds(id)).join(), { timeout: 10_000 }).not.toBe(before);
}

/** Opens the menu, checks the reason and the item order, then chooses `Republish`. */
async function republishFromMenu(page: Page, current: string): Promise<void> {
  await trigger(page, current).click();
  const menu = page.getByRole("menu", { name: /^(Published|Live)$/ });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Republish",
    "View page",
    "Unpublish",
    "Archive",
  ]);
  await expect(page.getByText("Your latest changes aren't live yet.").first()).toBeVisible();
  await menu.getByRole("menuitem", { name: "Republish" }).click();
  const question = page.getByRole("dialog", { name: "The text may be hard to read." });
  if (
    await question.waitFor({ state: "visible", timeout: 1500 }).then(
      () => true,
      () => false,
    )
  ) {
    await question.getByRole("button", { name: "Publish anyway" }).click();
  }
}

/** Opens the photo's focal sheet from the rail, moves it with `change`, and saves it. */
async function saveFocal(
  page: Page,
  tile: string | RegExp,
  change: "nudge right" | "reset to centre",
): Promise<void> {
  const rail = page.getByRole("complementary", { name: "Media" });
  await openTile(page, tile);
  await rail.getByRole("button", { name: "Focal point" }).click();
  const sheet = page.getByRole("dialog", { name: "Where should the crop hold on?" });
  if (change === "nudge right") {
    await sheet.getByRole("button", { name: "Focal point", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
  } else {
    await sheet.getByRole("button", { name: "Reset to centre" }).click();
  }
  await sheet.getByRole("button", { name: "Save focal point" }).click();
  await expect(sheet).toHaveCount(0);
}

let id = "";

test.describe.configure({ mode: "serial" });

test.describe("draft-ahead indicator on the topbar (feature 003)", () => {
  test("desktop 1440: Published, Republish after a bio edit, undo, a reorder, republish with no reload", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    id = await buildCat(page, { name: "Charlotte" });
    await publishCat(page);

    // Just published: in sync, blue dot, the word the cat has always had.
    const published = trigger(page, "Published");
    await expect(published).toBeVisible();
    await expect(dot(published)).toHaveClass(/bg-blue/);
    await runAxe(page);

    // A bio edit: Republish with the clay dot within 2 s of the save.
    await editBio(page, id, "!");
    const republish = trigger(page, "Republish");
    await expect(republish).toBeVisible(WITHIN_TWO_SECONDS);
    await expect(dot(republish)).toHaveClass(/bg-clay/);
    await expect(republish).toHaveAccessibleDescription("Your latest changes aren't live yet.");
    await runAxe(page);

    // Undo puts the draft back to what is live, and the word follows.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(trigger(page, "Published")).toBeVisible({ timeout: 10_000 });

    // The same edit again, then republish from the menu: nothing is published by the tap
    // that opens it, and the label comes back with no reload (SC-002).
    await editBio(page, id, "?");
    await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
    const liveBefore = (await publishedOnDisk(id)).updatedAt;
    await trigger(page, "Republish").click();
    expect((await publishedOnDisk(id)).updatedAt).toBe(liveBefore);
    await page.keyboard.press("Escape");
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Published")).toBeVisible({ timeout: 15_000 });
    expect((await publishedOnDisk(id)).updatedAt).not.toBe(liveBefore);

    // A second kind of change: reorder two sections with the move control.
    await moveBio(page, id, "Move down");
    await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Published")).toBeVisible({ timeout: 15_000 });

    // A photo edit (US2): the hero photo's focal point is not in the draft, yet it moves the
    // page. Moving it says `Republish` with the clay dot and no other edit; moving it back
    // to the same spot says `Published`; moving it again and republishing ends `Published`.
    await saveFocal(page, CAT_1, "nudge right");
    await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
    await expect(dot(trigger(page, "Republish"))).toHaveClass(/bg-clay/);
    await saveFocal(page, CAT_1, "reset to centre");
    await expect(trigger(page, "Published")).toBeVisible(WITHIN_TWO_SECONDS);
    await saveFocal(page, CAT_1, "nudge right");
    await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Published")).toBeVisible({ timeout: 15_000 });

    // A photo in the library but on no section changes nothing the page shows (US2.5).
    await upload(page, ["dim.jpg"]);
    await expect(trigger(page, "Published")).toBeVisible();
    await saveFocal(page, `${FAKE_DESCRIPTION}, dim.jpg`, "nudge right");
    await page.waitForTimeout(2500);
    await expect(trigger(page, "Published")).toBeVisible();
    await expect(trigger(page, "Republish")).toHaveCount(0);
  });

  test("phone 390: Live, Republish after a bio edit and after a reorder, then republish", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await page.goto(`/builder/${id}`);
    const live = trigger(page, "Live");
    await expect(live).toBeVisible();
    await expect(dot(live)).toHaveClass(/bg-blue/);
    await runAxe(page);

    await editBio(page, id, "#");
    const republish = trigger(page, "Republish");
    await expect(republish).toBeVisible(WITHIN_TWO_SECONDS);
    await expect(dot(republish)).toHaveClass(/bg-clay/);
    await runAxe(page);
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Live")).toBeVisible({ timeout: 15_000 });

    await moveBio(page, id, "Move up");
    await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Live")).toBeVisible({ timeout: 15_000 });
  });

  test("a draft cat never says Republish, and neither does an archived one, at both widths", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/builder/${id}`);
      // Make the live cat ahead, then archive it: the word is `Archived`, not `Republish`.
      await editBio(page, id, width === 1440 ? "a" : "b");
      await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);
      await trigger(page, "Republish").click();
      await page.getByRole("menuitem", { name: "Archive" }).click();
      await page
        .getByRole("dialog", { name: "Archive Charlotte?" })
        .getByRole("button", { name: "Archive" })
        .click();
      await expect(trigger(page, "Archived")).toBeVisible({ timeout: 10_000 });
      await expect(trigger(page, "Republish")).toHaveCount(0);
      await draftSaved(page);
      await page.goto(`/builder/${id}`);
      await expect(trigger(page, "Archived")).toBeVisible();
      await expect(trigger(page, "Republish")).toHaveCount(0);
      await runAxe(page);
      // Restored, the cat is live again and still ahead of its page.
      await trigger(page, "Archived").click();
      await page.getByRole("menuitem", { name: "Restore" }).click();
      await expect(trigger(page, "Republish")).toBeVisible();
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/builder");
    await page.getByRole("button", { name: /^New cat$/ }).click();
    await expect(page).toHaveURL(/\/builder\/[a-z2-7]{8}$/);
    const draftId = new URL(page.url()).pathname.split("/").pop() ?? "";
    await expect(trigger(page, "Publish")).toBeVisible();
    await expect(trigger(page, "Republish")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(trigger(page, "Republish")).toHaveCount(0);
    expect(draftId).toMatch(/^[a-z2-7]{8}$/);
    await deleteCat(page, "Unnamed cat");
  });
});

/** The card on the list that is named `name`. */
function card(page: Page, name: string): Locator {
  return page.getByRole("article", { name, exact: true });
}

/**
 * T053 (US3): three live cats, one with a change that is not live. The list marks that card
 * only (SC-004), the chip is as tall as the LIVE badge beside it, axe is clean (SC-007), a
 * draft cat and an archived cat with edits get no chip, and republishing takes it away
 * (FR-013, list part).
 */
test("the list marks only the live cat that is ahead, and the mark goes after a republish", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const seeded = seedCats(2, 0);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto("/builder");
    const chips = page.getByText("changes not live", { exact: true });
    await expect(card(page, "Charlotte").getByText("changes not live")).toBeVisible();
    await expect(chips).toHaveCount(1);
    for (const cat of seeded) {
      await expect(card(page, cat.name).getByText("LIVE", { exact: true })).toBeVisible();
      await expect(card(page, cat.name).getByText("changes not live")).toHaveCount(0);
    }

    // The chip is exactly as tall as the badge beside it.
    const chip = await chips.boundingBox();
    const badge = await card(page, "Charlotte").getByText("LIVE", { exact: true }).boundingBox();
    if (chip === null || badge === null) throw new Error("the chip or the badge has no box");
    expect(chip.height).toBeCloseTo(badge.height, 1);
    await runAxe(page);

    // A draft cat with a name, and an archived cat that is still ahead: no chip on either.
    await page.getByRole("button", { name: /^New cat$/ }).click();
    await expect(page).toHaveURL(/\/builder\/[a-z2-7]{8}$/);
    await page.goto("/builder");
    await expect(card(page, "Unnamed cat").getByText("DRAFT")).toBeVisible();
    await expect(chips).toHaveCount(1);
    await deleteCat(page, "Unnamed cat");

    await page.goto(`/builder/${id}`);
    await trigger(page, "Republish").click();
    await page.getByRole("menuitem", { name: "Archive" }).click();
    await page
      .getByRole("dialog", { name: "Archive Charlotte?" })
      .getByRole("button", { name: "Archive" })
      .click();
    await expect(trigger(page, "Archived")).toBeVisible({ timeout: 10_000 });
    await draftSaved(page);
    await page.goto("/builder");
    await expect(card(page, "Charlotte").getByText("ARCHIVED")).toBeVisible();
    await expect(chips).toHaveCount(0);

    // Restored, the cat is ahead again; republished, the chip is gone.
    await page.goto(`/builder/${id}`);
    await trigger(page, "Archived").click();
    await page.getByRole("menuitem", { name: "Restore" }).click();
    await expect(trigger(page, "Republish")).toBeVisible();
    await page.goto("/builder");
    await expect(chips).toHaveCount(1);
    await page.goto(`/builder/${id}`);
    await republishFromMenu(page, "Republish");
    await expect(trigger(page, "Published")).toBeVisible({ timeout: 15_000 });
    await page.goto("/builder");
    await expect(card(page, "Charlotte").getByText("LIVE", { exact: true })).toBeVisible();
    await expect(chips).toHaveCount(0);
  } finally {
    await removeSeeded(seeded);
  }
});

/** The six bar controls of the phone bar, by the names a person hears. */
function barControls(page: Page, publishName: string): Record<string, Locator> {
  const bar = page.locator("header");
  return {
    name: bar.getByRole("heading", { level: 1 }),
    saveDot: bar.getByRole("status").locator("span[aria-hidden='true']").first(),
    undo: bar.getByRole("button", { name: "Undo" }),
    redo: bar.getByRole("button", { name: "Redo" }),
    preview: bar.getByRole("link", { name: "Preview" }),
    publish: bar.getByRole("button", { name: publishName, exact: true }),
  };
}

/**
 * T039: with the cat ahead, at 360, 375 and 390 px, every bar control sits fully inside
 * the viewport, each tappable one is at least 44 px, and nothing scrolls sideways.
 */
test("the phone bar fits at 360, 375 and 390 px with the cat ahead (FR-018, SC-006)", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto(`/builder/${id}`);
  await editBio(page, id, "z");
  await expect(trigger(page, "Republish")).toBeVisible(WITHIN_TWO_SECONDS);

  for (const width of [390, 375, 360]) {
    await page.setViewportSize({ width, height: 844 });
    const controls = barControls(page, "Republish");
    const measured: Record<string, { x: number; right: number; w: number; h: number }> = {};
    for (const [label, control] of Object.entries(controls)) {
      // The save dot is left out on a live cat's phone bar (the publish dot carries it),
      // except while a save has failed: measured only when it is drawn.
      if (label === "saveDot" && (await control.count()) === 0) continue;
      await expect(control, `${label} at ${width}px`).toBeVisible();
      const box = await control.boundingBox();
      if (box === null) throw new Error(`${label} has no box at ${width}px`);
      measured[label] = { x: box.x, right: box.x + box.width, w: box.width, h: box.height };
      expect(box.x, `${label} left edge at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${label} right edge at ${width}px`).toBeLessThanOrEqual(width);
    }
    for (const tappable of ["undo", "redo", "preview", "publish"]) {
      const box = measured[tappable];
      expect(box?.h, `${tappable} height at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(box?.w, `${tappable} width at ${width}px`).toBeGreaterThanOrEqual(44);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `page scroll width at ${width}px`,
    ).toBeLessThanOrEqual(width);
    // Evidence for the record: the name's width is what gives way.
    test
      .info()
      .annotations.push({ type: `ladder ${width}px`, description: JSON.stringify(measured) });
    if (width === 360) {
      await page.screenshot({ path: "test-results/draft-ahead-360.png" });
    }
  }

  // Leave the store as found: restore sync, then take the cat off the site and delete it.
  await republishFromMenu(page, "Republish");
  await expect(trigger(page, "Live")).toBeVisible({ timeout: 15_000 });
  await trigger(page, "Live").click();
  await page.getByRole("menuitem", { name: "Unpublish" }).click();
  await page
    .getByRole("dialog", { name: /^Take Charlotte off the site\?$/ })
    .getByRole("button", { name: "Move to draft" })
    .click();
  await expect(trigger(page, "Publish")).toBeVisible();
  await deleteCat(page, "Charlotte");
});
