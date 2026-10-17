import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublishActionResult } from "@/app/actions/_lib/publishing";
import type { ProfileDocument } from "@/core/profile/schema";
import { Builder } from "@/ui/builder/Builder";
import { PublishButton } from "@/ui/builder/PublishButton";
import { AHEAD_NOTE, UP_TO_DATE } from "@/ui/builder/publish-strings";
import { Topbar } from "@/ui/builder/Topbar";
import type { Publication, Publishing } from "@/ui/builder/use-publishing";
import { BIO, DOC, HERO } from "./canvas-fixtures";
import { CAT } from "./media-fixtures";

// Publishing from the builder (FR-031, FR-056, FR-058, FR-060, FR-086, FR-087; CONTENT.md
// → Toasts, Modals, Publish validation): the readiness panel lists the server's problems
// and scrolls to the first gap; the contrast question's `Restore to passing` is exactly
// the `set_theme` core's `restoreToPassing` gives, recorded so ⌘Z brings the theme back;
// the state menu offers the ways on for a live and an archived cat; unpublish asks first
// and offers Undo. The Server Actions are fakes; the draft PUT is a stubbed fetch.

const actions = {
  publish: vi.fn<() => Promise<PublishActionResult>>(),
  unpublish: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
};
vi.mock("@/app/actions/publishing", () => ({
  publish: () => actions.publish(),
  unpublish: () => actions.unpublish(),
  archive: () => actions.archive(),
  restore: () => actions.restore(),
}));

const URL = "http://localhost:3000/cats/charlotte-abcdefgh";
const LIVE: PublishActionResult = { ok: true, url: URL, warnings: [] };
const fetchSpy = vi.fn<typeof fetch>();
const scrollSpy = vi.fn();

/** Answers a sync question `in_sync` and every other request with `draft` (research R3). */
function byUrl(draft: () => Response | Promise<Response>): typeof fetch {
  return async (input) =>
    String(input).endsWith("/sync") ? Response.json({ sync: "in_sync" }) : draft();
}

/** The `PUT /draft` calls the spy has seen: the only calls these tests count. */
function draftPuts() {
  return fetchSpy.mock.calls.filter(
    ([url, init]) => String(url).endsWith("/draft") && init?.method === "PUT",
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
  fetchSpy.mockReset();
  fetchSpy.mockImplementation(
    byUrl(() => Response.json({ updatedAt: "2026-09-11T12:00:00.000Z" })),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Element.prototype.scrollIntoView = scrollSpy;
  scrollSpy.mockReset();
  for (const action of Object.values(actions)) action.mockReset();
  actions.publish.mockResolvedValue(LIVE);
  actions.unpublish.mockResolvedValue({ ok: true });
  actions.archive.mockResolvedValue({ ok: true });
  actions.restore.mockResolvedValue({ ok: true, url: URL });
});
afterEach(() => vi.unstubAllGlobals());

const DRAFT: Publication = { state: "draft", url: null };

/** A document with nothing missing, so only the contrast can stand in the way. Its hero's
 *  photo is `CAT` — pass `[CAT]` as `renderBuilder`'s assets so the library resolves it. */
const READY: ProfileDocument = {
  ...DOC,
  age: "3 years",
  sex: "female",
  blocks: [
    { id: HERO, type: "hero", mediaId: CAT.id },
    { id: BIO, type: "bio", content: { paragraphs: [{ runs: [{ text: "Purrs." }] }] } },
  ],
};

function renderBuilder(
  doc: ProfileDocument = DOC,
  publication: Publication = DRAFT,
  assets: (typeof CAT)[] = [],
) {
  return render(
    <Builder document={doc} assets={assets} publication={publication} now={doc.updatedAt} />,
  );
}

const publishButton = () => screen.getByRole("button", { name: "Publish" });

describe("readiness", () => {
  it("lists what is missing as a lead and buttons, and scrolls to and focuses the first gap", async () => {
    const user = userEvent.setup();
    actions.publish.mockResolvedValue({
      ok: false,
      error: { code: "refused", message: "Two things missing: …" },
      problems: ["Give the cat a name.", "The bio is empty."],
    });
    renderBuilder(
      {
        ...DOC,
        name: "",
        age: "3 years",
        sex: "female",
        blocks: [
          { id: HERO, type: "hero", mediaId: CAT.id },
          { id: BIO, type: "bio", content: { paragraphs: [] } },
        ],
      },
      DRAFT,
      [CAT],
    );
    await user.click(publishButton());
    const panel = await screen.findByRole("alert");
    expect(panel).toHaveAccessibleName("Two things missing:");
    const items = within(panel)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items).toEqual(["Give the cat a name.", "The bio is empty."]);
    // The first gap is the name field: scrolled to and focused without a click.
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();

    await user.click(within(panel).getByRole("button", { name: "The bio is empty." }));
    expect(scrollSpy).toHaveBeenCalledTimes(2);
    const frame = document.getElementById(`block-${BIO}`);
    expect(frame).not.toBeNull();
    expect(frame).toContainElement(document.activeElement as HTMLElement);

    await user.click(within(panel).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a problem's button is reached by Tab and Enter reveals its gap; Dismiss closes from the keyboard (keyboard path)", async () => {
    const user = userEvent.setup();
    actions.publish.mockResolvedValue({
      ok: false,
      error: { code: "refused", message: "…" },
      problems: ["Give the cat a name.", "The bio is empty."],
    });
    renderBuilder(
      {
        ...DOC,
        name: "",
        age: "3 years",
        sex: "female",
        blocks: [
          { id: HERO, type: "hero", mediaId: CAT.id },
          { id: BIO, type: "bio", content: { paragraphs: [] } },
        ],
      },
      DRAFT,
      [CAT],
    );
    publishButton().focus();
    await user.keyboard("{Enter}");
    const panel = await screen.findByRole("alert");
    // The refusal focused the first gap, the name; Shift+Tab walks back into the panel.
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
    within(panel).getByRole("button", { name: "Give the cat a name." }).focus();
    await user.tab();
    expect(within(panel).getByRole("button", { name: "The bio is empty." })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(document.getElementById(`block-${BIO}`)).toContainElement(
      document.activeElement as HTMLElement,
    );
    within(panel).getByRole("button", { name: "Dismiss" }).focus();
    await user.keyboard(" ");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("focuses the editor's own control, never the drag handle: the photo picker, the hero's photo", async () => {
    const user = userEvent.setup();
    actions.publish.mockResolvedValue({
      ok: false,
      error: { code: "refused", message: "…" },
      problems: ["The hero has no photo.", "The photo section has no photo."],
    });
    renderBuilder({
      ...DOC,
      age: "3 years",
      sex: "female",
      blocks: [
        { id: HERO, type: "hero", mediaId: null },
        { id: "photoaaaaaaa", type: "photo", mediaId: null },
      ],
    });
    await user.click(publishButton());
    const panel = await screen.findByRole("alert");
    // The first gap, revealed on refusal: the hero's own picker, inside the hero frame.
    expect(document.activeElement).toHaveAccessibleName("Pick a photo");
    expect(document.getElementById(`block-${HERO}`)).toContainElement(
      document.activeElement as HTMLElement,
    );
    await user.click(
      within(panel).getByRole("button", { name: "The photo section has no photo." }),
    );
    expect(document.activeElement).toHaveAccessibleName("Pick a photo");
    expect(document.getElementById("block-photoaaaaaaa")).toContainElement(
      document.activeElement as HTMLElement,
    );
    expect(document.activeElement).not.toHaveAccessibleName(/Drag|Move/);
  });

  it("follows the live document: a fixed item leaves the list, and the panel goes when nothing is missing", async () => {
    const user = userEvent.setup();
    actions.publish.mockResolvedValue({
      ok: false,
      error: { code: "refused", message: "…" },
      problems: ["Give the cat a name."],
    });
    renderBuilder({ ...READY, name: "" }, DRAFT, [CAT]);
    await user.click(publishButton());
    const panel = await screen.findByRole("alert");
    expect(within(panel).getAllByRole("listitem")).toHaveLength(1);
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Charlotte{Enter}");
    expect(screen.queryByRole("alert")).toBeNull();
    // A revealed gap is revealed once per refusal, not on every edit.
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  it("sends the pending draft before asking the server to publish", async () => {
    const user = userEvent.setup();
    renderBuilder();
    await user.type(screen.getByRole("textbox", { name: "Age" }), "3{Enter}");
    await user.click(publishButton());
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    expect(draftPuts()).toHaveLength(1);
    const body = JSON.parse(String(draftPuts()[0]?.[1]?.body)) as ProfileDocument;
    expect(body.age).toBe("3");
    const putAt = fetchSpy.mock.calls.findIndex(
      ([url, init]) => String(url).endsWith("/draft") && init?.method === "PUT",
    );
    expect(fetchSpy.mock.invocationCallOrder[putAt]).toBeLessThan(
      actions.publish.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("shows a failed save as the error and does not publish", async () => {
    const user = userEvent.setup();
    fetchSpy.mockImplementation(
      byUrl(() =>
        Response.json(
          { error: { code: "invalid", message: "The name is too long." } },
          { status: 400 },
        ),
      ),
    );
    renderBuilder();
    await user.type(screen.getByRole("textbox", { name: "Age" }), "3{Enter}");
    await user.click(publishButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("The name is too long.");
    expect(actions.publish).not.toHaveBeenCalled();
  });
});

describe("the contrast question (FR-031)", () => {
  const FAILING: ProfileDocument = {
    ...READY,
    theme: { preset: "sand", warmth: 0.5, contrast: 0 },
  };

  it("names what fails; Restore to passing is one undoable set_theme to 0.5/0.5, then publishes", async () => {
    const user = userEvent.setup();
    renderBuilder(FAILING, DRAFT, [CAT]);
    await user.click(publishButton());
    const dialog = screen.getByRole("dialog", { name: "The text may be hard to read." });
    expect(dialog).toHaveAccessibleDescription(
      "Sand at this contrast is 3.0:1; the floor is 4.5:1.",
    );
    expect(actions.publish).not.toHaveBeenCalled();
    // Restore to passing is the primary answer; Publish anyway and Not now are outlines.
    const buttons = within(dialog).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Not now",
      "Publish anyway",
      "Restore to passing",
    ]);
    expect(buttons[2]).toHaveClass("bg-blue");
    expect(buttons[1]).not.toHaveClass("bg-blue");

    await user.click(within(dialog).getByRole("button", { name: "Restore to passing" }));
    const slider = (name: string) => screen.getByRole("slider", { name });
    expect(slider("contrast")).toHaveValue("0.5");
    expect(slider("warmth")).toHaveValue("0.5");
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    // The published draft carries the restored theme, sent before the call.
    const body = JSON.parse(String(draftPuts()[0]?.[1]?.body)) as ProfileDocument;
    expect(body.theme).toEqual({ preset: "sand", warmth: 0.5, contrast: 0.5 });
    expect(
      await screen.findByText(`Charlotte is live at ${URL.replace("http://", "")}.`),
    ).toBeVisible();

    await user.keyboard("{Meta>}z{/Meta}");
    expect(slider("contrast")).toHaveValue("0");
  });

  it("Publish anyway publishes over the warning; Not now and Escape publish nothing", async () => {
    const user = userEvent.setup();
    renderBuilder(FAILING, DRAFT, [CAT]);
    await user.click(publishButton());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(publishButton());
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(actions.publish).not.toHaveBeenCalled();
    await user.click(publishButton());
    await user.click(screen.getByRole("button", { name: "Publish anyway" }));
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("slider", { name: "contrast" })).toHaveValue("0");
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
  });
});

describe("the topbar's size", () => {
  it("Publish and the Published trigger are dense chrome buttons; the trigger's dot is 6px", () => {
    const { unmount } = renderBuilder();
    expect(publishButton()).toHaveClass("text-ui-dense", "min-h-44");
    expect(publishButton()).not.toHaveClass("text-ui");
    unmount();
    renderBuilder(DOC, { state: "live", url: URL });
    const trigger = screen.getByRole("button", { name: "Published" });
    expect(trigger).toHaveClass("text-ui-dense", "min-h-44");
    const dot = trigger.querySelector("[aria-hidden]");
    expect(dot).toHaveClass("size-6", "bg-blue");
    expect(dot).not.toHaveClass("size-8");
  });
});

describe("the state menu", () => {
  const LIVE_CAT: Publication = { state: "live", url: URL };

  it("offers the page, republish, unpublish and archive for a live cat, by keyboard", async () => {
    const user = userEvent.setup();
    renderBuilder(DOC, LIVE_CAT);
    const trigger = screen.getByRole("button", { name: "Published" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await user.click(trigger);
    const menu = screen.getByRole("menu", { name: "Published" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "View page",
      "Republish",
      "Unpublish",
      "Archive",
    ]);
    expect(items[0]).toHaveAttribute("href", URL);
    expect(items[0]).toHaveAttribute("target", "_blank");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(items[1]).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(items[3]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(items[3]).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    // Tab closes too, so focus never lands behind an open menu.
    await user.click(trigger);
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("opens from Enter on the trigger and Enter on an item runs it — Republish publishes (keyboard path)", async () => {
    const user = userEvent.setup();
    renderBuilder(DOC, LIVE_CAT);
    const trigger = screen.getByRole("button", { name: "Published" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const menu = screen.getByRole("menu", { name: "Published" });
    expect(within(menu).getByRole("menuitem", { name: "View page" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(within(menu).getByRole("menuitem", { name: "Republish" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(
      await screen.findByText(`Charlotte is live at ${URL.replace("http://", "")}.`),
    ).toBeVisible();
  });

  it("unpublish asks first in CONTENT.md's words, then offers Undo, which publishes again", async () => {
    const user = userEvent.setup();
    renderBuilder({ ...DOC, sex: "female" }, LIVE_CAT);
    await user.click(screen.getByRole("button", { name: "Published" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    const dialog = screen.getByRole("dialog", { name: "Take Charlotte off the site?" });
    expect(dialog).toHaveAccessibleDescription(
      "Her page stops working and she leaves the event carousel. Everything you wrote is kept as a draft.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Keep her live" }));
    expect(actions.unpublish).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Published" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    await user.click(screen.getByRole("button", { name: "Move to draft" }));
    await waitFor(() => expect(actions.unpublish).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: "Publish" })).toBeInTheDocument();
    const toast = screen.getByText(
      "Charlotte is back to draft. She's off the site and off the carousel.",
    );
    expect(toast).toBeVisible();
    const region = toast.closest('[role="status"]');
    if (!(region instanceof HTMLElement)) throw new Error("no toast region");
    await user.click(within(region).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
  });

  it("archive asks first, then offers Restore and Unpublish; Restore brings the page back", async () => {
    const user = userEvent.setup();
    renderBuilder({ ...DOC, sex: "male" }, LIVE_CAT);
    await user.click(screen.getByRole("button", { name: "Published" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    const dialog = screen.getByRole("dialog", { name: "Archive Charlotte?" });
    expect(dialog).toHaveAccessibleDescription(
      "His page comes down and he leaves the carousel. Everything is kept exactly as it was.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(actions.archive).toHaveBeenCalledTimes(1));
    const archived = await screen.findByRole("button", { name: "Archived" });
    await user.click(archived);
    const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["Restore", "Unpublish"]);
    await user.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    const ask = screen.getByRole("dialog", { name: "Take Charlotte off the site?" });
    expect(ask).toHaveAccessibleDescription(
      "He's archived now; this makes him a plain draft again.",
    );
    await user.click(within(ask).getByRole("button", { name: "Keep him archived" }));
    await user.click(archived);
    await user.click(screen.getByRole("menuitem", { name: "Restore" }));
    await waitFor(() => expect(actions.restore).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View page" })).toBeInTheDocument();
  });

  it("shows an action's refusal as an error toast and changes nothing", async () => {
    const user = userEvent.setup();
    actions.archive.mockResolvedValue({
      ok: false,
      error: { code: "refused", message: "Only a live profile can be archived." },
    });
    renderBuilder(DOC, LIVE_CAT);
    await user.click(screen.getByRole("button", { name: "Published" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only a live profile can be archived.",
    );
    expect(screen.getByRole("button", { name: "Published" })).toBeInTheDocument();
  });

  it("the live toast opens the page in a new tab and goes away by itself", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const open = vi.fn();
    vi.stubGlobal("open", open);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderBuilder();
    await user.click(publishButton());
    const view = await screen.findByRole("button", { name: "View page" });
    await user.click(view);
    expect(open).toHaveBeenCalledWith(URL, "_blank", "noopener,noreferrer");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(screen.queryByRole("button", { name: "View page" })).toBeNull();
    vi.useRealTimers();
  });
});

// Feature 003 (contracts/topbar-menu-card.md): when the live page is behind the draft the
// trigger says `Republish` with a clay dot, the menu opens with the reason and leads with
// `Republish`, and a polite live region says the change once. Rendered straight on the
// component: the hook that supplies `ahead` comes later.
describe("the draft-ahead states (feature 003)", () => {
  const PAGE: Publication = { state: "live", url: URL };

  function stub(publication: Publication, busy = false): Publishing {
    return {
      publication,
      busy,
      problems: null,
      refusals: 0,
      question: null,
      toast: null,
      publish: vi.fn(),
      publishAnyway: vi.fn(),
      restoreAndPublish: vi.fn(),
      ask: vi.fn(),
      keep: vi.fn(),
      unpublish: vi.fn(),
      archive: vi.fn(),
      restore: vi.fn(),
      undoUnpublish: vi.fn(),
      dismissProblems: vi.fn(),
      dismissToast: vi.fn(),
    };
  }

  const liveRegion = () => document.querySelector("[aria-live]");

  it("in sync keeps today's words and the blue dot, at both widths, with no note", () => {
    const { unmount } = render(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    const trigger = screen.getByRole("button", { name: "Published" });
    expect(trigger.querySelector("[aria-hidden]")).toHaveClass("bg-blue");
    expect(trigger).not.toHaveAttribute("aria-describedby");
    unmount();
    render(<PublishButton publishing={stub(PAGE)} ahead={false} compact />);
    expect(screen.getByRole("button", { name: "Live" })).toBeInTheDocument();
  });

  it("ahead: the trigger says Republish at desktop and phone width, with a clay aria-hidden dot", () => {
    const { unmount } = render(<PublishButton publishing={stub(PAGE)} ahead />);
    for (const compact of [false, true]) {
      if (compact) render(<PublishButton publishing={stub(PAGE)} ahead compact />);
      const trigger = screen.getByRole("button", { name: "Republish" });
      const dot = trigger.querySelector("[aria-hidden]");
      expect(dot).toHaveAttribute("aria-hidden", "true");
      expect(dot).toHaveClass("bg-clay", "size-6", "rounded-pill");
      expect(dot).not.toHaveClass("bg-blue");
      expect(trigger).toHaveAttribute("aria-haspopup", "menu");
      if (!compact) unmount();
    }
  });

  it("draft, archived and unknown show no Republish and no clay dot", () => {
    const { unmount } = render(
      <PublishButton publishing={stub({ state: "draft", url: null })} ahead />,
    );
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Republish" })).toBeNull();
    unmount();
    const archived = render(
      <PublishButton publishing={stub({ state: "archived", url: URL })} ahead />,
    );
    const trigger = screen.getByRole("button", { name: "Archived" });
    expect(trigger.querySelector("[aria-hidden]")).toHaveClass("bg-meta");
    expect(trigger.querySelector("[aria-hidden]")).not.toHaveClass("bg-clay");
    expect(trigger).not.toHaveAttribute("aria-describedby");
    archived.unmount();
    // `unknown` reaches the component as ahead={false}: identical to in sync.
    render(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    expect(screen.queryByRole("button", { name: "Republish" })).toBeNull();
  });

  it("the trigger is described by a hidden element holding the note only while ahead", () => {
    const { rerender } = render(<PublishButton publishing={stub(PAGE)} ahead />);
    const trigger = screen.getByRole("button", { name: "Republish" });
    const id = trigger.getAttribute("aria-describedby");
    expect(id).not.toBeNull();
    const described = document.getElementById(id ?? "");
    expect(described).toHaveTextContent(AHEAD_NOTE);
    expect(described).toHaveClass("sr-only");
    expect(trigger).toHaveAccessibleDescription(AHEAD_NOTE);
    rerender(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    expect(screen.getByRole("button", { name: "Published" })).not.toHaveAttribute(
      "aria-describedby",
    );
  });

  it("the live region is polite with no role, empty on first paint, speaks on change and not on a quiet rerender", () => {
    const { rerender } = render(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    const region = liveRegion();
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).not.toHaveAttribute("role");
    expect(region).toHaveTextContent("");
    rerender(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    expect(liveRegion()).toHaveTextContent("");
    rerender(<PublishButton publishing={stub(PAGE)} ahead />);
    expect(liveRegion()).toHaveTextContent(AHEAD_NOTE);
    rerender(<PublishButton publishing={stub(PAGE)} ahead />);
    expect(liveRegion()).toHaveTextContent(AHEAD_NOTE);
    rerender(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    expect(liveRegion()).toHaveTextContent(UP_TO_DATE);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("the live region is empty on first paint even when the page starts ahead", () => {
    render(<PublishButton publishing={stub(PAGE)} ahead />);
    expect(liveRegion()).toHaveTextContent("");
  });

  it("the Topbar keeps exactly one role=status with the ahead button in it", () => {
    render(
      <Topbar
        profileId="abcdefgh"
        name="Charlotte"
        save={{ status: "saved", savedAt: "2026-09-11T12:00:08.000Z" }}
        now="2026-09-11T12:00:10.000Z"
        canUndo
        canRedo={false}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        publish={<PublishButton publishing={stub(PAGE)} ahead />}
      />,
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Republish" })).toBeInTheDocument();
  });

  it("opening the menu publishes nothing; ahead it opens with the note, then Republish, View page, Unpublish, Archive", async () => {
    const user = userEvent.setup();
    const publishing = stub(PAGE);
    render(<PublishButton publishing={publishing} ahead />);
    await user.click(screen.getByRole("button", { name: "Republish" }));
    expect(publishing.publish).not.toHaveBeenCalled();
    const menu = screen.getByRole("menu", { name: "Published" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Republish",
      "View page",
      "Unpublish",
      "Archive",
    ]);
    expect(items[0]).toHaveFocus();
    const note = screen.getByText(AHEAD_NOTE, { selector: "p" });
    expect(menu.parentElement).toContainElement(note);
    expect(menu).not.toContainElement(note);
    expect(note.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(publishing.publish).toHaveBeenCalledTimes(1);
  });

  it("in sync the menu has no note and keeps today's order", async () => {
    const user = userEvent.setup();
    render(<PublishButton publishing={stub(PAGE)} ahead={false} />);
    await user.click(screen.getByRole("button", { name: "Published" }));
    expect(screen.queryByText(AHEAD_NOTE, { selector: "p" })).toBeNull();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "View page",
      "Republish",
      "Unpublish",
      "Archive",
    ]);
  });

  it.each([
    [true, "Republish"],
    [false, "Published"],
  ])("the trigger says %s=%s, the menu keeps the in-sync name", async (ahead, trigger) => {
    const user = userEvent.setup();
    render(<PublishButton publishing={stub(PAGE)} ahead={ahead} />);
    await user.click(screen.getByRole("button", { name: trigger }));
    expect(screen.getByRole("menu", { name: "Published" })).toBeInTheDocument();
  });

  it("an archived menu is unchanged even if told ahead", async () => {
    const user = userEvent.setup();
    render(<PublishButton publishing={stub({ state: "archived", url: URL })} ahead />);
    await user.click(screen.getByRole("button", { name: "Archived" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Restore",
      "Unpublish",
    ]);
    expect(screen.queryByText(AHEAD_NOTE, { selector: "p" })).toBeNull();
  });

  it("with the phone's note too, the ahead note comes first and the save line below it", async () => {
    const user = userEvent.setup();
    render(<PublishButton publishing={stub(PAGE)} ahead compact note="Draft saved 2s ago" />);
    await user.click(screen.getByRole("button", { name: "Republish" }));
    const ahead = screen.getByText(AHEAD_NOTE, { selector: "p" });
    const save = screen.getByText("Draft saved 2s ago");
    expect(ahead.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("menu", { name: "Live" })).toBeInTheDocument();
  });

  it("keyboard: Enter and Space open, arrows and Home/End walk, Escape and Tab return focus", async () => {
    const user = userEvent.setup();
    render(<PublishButton publishing={stub(PAGE)} ahead />);
    const trigger = screen.getByRole("button", { name: "Republish" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(items[1]).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(items[3]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(items[3]).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getAllByRole("menuitem")[0]).toHaveFocus();
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("while the helper is working Republish is refused with onBlocked and publishes nothing", async () => {
    const user = userEvent.setup();
    const publishing = stub(PAGE);
    const onBlocked = vi.fn();
    render(<PublishButton publishing={publishing} ahead blocked onBlocked={onBlocked} />);
    await user.click(screen.getByRole("button", { name: "Republish" }));
    await user.click(screen.getByRole("menuitem", { name: "Republish" }));
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(publishing.publish).not.toHaveBeenCalled();
  });
});
