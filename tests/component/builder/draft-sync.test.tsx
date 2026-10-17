import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublishActionResult } from "@/app/actions/_lib/publishing";
import type { SyncCheck } from "@/core/profile/sync-state";
import { Builder } from "@/ui/builder/Builder";
import { UP_TO_DATE } from "@/ui/builder/publish-strings";
import type { Publication } from "@/ui/builder/use-publishing";
import type { AssetView } from "@/adapters/pipeline/asset-view";
import type { ActionResult } from "@/app/actions/_lib/guard";
import type { EditedAsset } from "@/app/actions/_lib/media";
import { DOC } from "./canvas-fixtures";
import { CAT, CAT_NAME } from "./media-fixtures";

// The draft-ahead hook through <Builder> (feature 003, research R3; FR-012, FR-013, FR-015):
// the first value comes from the page, a saved draft asks the server once, the newest
// question always wins, a failed question is silent, and a publish does not let an older
// answer undo it. `fetch` is faked by URL; the Server Actions are fakes.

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

const media = {
  setFocalPoint: vi.fn<(input: unknown) => Promise<ActionResult<EditedAsset>>>(),
};
vi.mock("@/app/actions/media", () => ({
  setFocalPoint: (input: unknown) => media.setFocalPoint(input),
  setAltText: vi.fn(),
  trimVideo: vi.fn(),
  clearTrim: vi.fn(),
  deleteMedia: vi.fn(),
  beginUpload: vi.fn(),
  finalizeUpload: vi.fn(),
  enhancePhoto: vi.fn(),
}));

const URL = "http://localhost:3000/cats/charlotte-abcdefgh";
const LIVE: Publication = { state: "live", url: URL };
const fetchSpy = vi.fn<typeof fetch>();
let stamp = 0;

/** A question the test answers by hand; `ignoresAbort` models a slow reply that lands anyway. */
interface Held {
  signal: AbortSignal | null | undefined;
  answer: (response: Response | Error) => void;
}
let held: Held[] = [];
/** What the next sync question gets; a function, so a test can hold or fail it. */
let onSync: (init: RequestInit | undefined) => Promise<Response> = async () =>
  Response.json({ sync: "in_sync" });

/** Holds the question until `answer` is called, ignoring the abort signal. */
function hold(init: RequestInit | undefined): Promise<Response> {
  return new Promise((resolve, reject) => {
    held.push({
      signal: init?.signal,
      answer: (response) => (response instanceof Error ? reject(response) : resolve(response)),
    });
  });
}

const syncCalls = () => fetchSpy.mock.calls.filter(([url]) => String(url).endsWith("/sync"));

beforeEach(() => {
  held = [];
  stamp = 0;
  onSync = async () => Response.json({ sync: "in_sync" });
  vi.stubGlobal("fetch", fetchSpy);
  fetchSpy.mockReset();
  fetchSpy.mockImplementation(async (input, init) => {
    if (String(input).endsWith("/sync")) return onSync(init);
    stamp += 1;
    return Response.json({
      updatedAt: new Date(Date.UTC(2026, 8, 11, 12, 0, stamp)).toISOString(),
    });
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Element.prototype.scrollIntoView = vi.fn();
  for (const action of Object.values(actions)) action.mockReset();
  media.setFocalPoint.mockReset();
  actions.publish.mockResolvedValue({ ok: true, url: URL, warnings: [] });
  actions.unpublish.mockResolvedValue({ ok: true });
  actions.archive.mockResolvedValue({ ok: true });
  actions.restore.mockResolvedValue({ ok: true, url: URL });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderBuilder(
  publication: Publication = LIVE,
  initialSync?: SyncCheck,
  assets: AssetView[] = [],
) {
  return render(
    <Builder
      document={DOC}
      assets={assets}
      publication={publication}
      now={DOC.updatedAt}
      {...(initialSync === undefined ? {} : { initialSync })}
    />,
  );
}

const name = () => screen.getByRole("textbox", { name: "Name" });
const trigger = (label: string) => screen.queryByRole("button", { name: label });

/** One edit of the name and the save it causes, sent at once (the page hiding flushes). */
async function saveAnEdit(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(name(), `${text}{Enter}`);
  await act(async () => {
    fireEvent(window, new Event("pagehide"));
  });
}

describe("when the page asks", () => {
  it("makes no request on open: the first value is the page's, and not_live reads as unknown", () => {
    renderBuilder(LIVE, "ahead");
    expect(trigger("Republish")).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(0);
    renderBuilder(LIVE, "not_live");
    expect(trigger("Published")).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(0);
  });

  it("asks once after a saved draft, with no-store, and shows Republish on ahead", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ sync: "ahead" });
    renderBuilder();
    expect(trigger("Published")).toBeInTheDocument();
    await saveAnEdit(user, "x");
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    const calls = syncCalls();
    expect(calls).toHaveLength(1);
    expect(String(calls[0]![0])).toBe("/api/profiles/abcdefgh/sync");
    expect(calls[0]![1]?.cache).toBe("no-store");
  });

  it("goes back to the in-sync look when the draft is changed back (US1.4)", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    await saveAnEdit(user, "{Backspace}");
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
  });

  it("stays quiet for a save that is already out of date, and asks once the newer one lands", async () => {
    const user = userEvent.setup();
    const puts: Array<(response: Response) => void> = [];
    fetchSpy.mockImplementation(async (input, init) => {
      if (String(input).endsWith("/sync")) return onSync(init);
      return new Promise<Response>((resolve) => puts.push(resolve));
    });
    renderBuilder();
    await saveAnEdit(user, "a");
    await waitFor(() => expect(puts).toHaveLength(1));
    await user.type(name(), "b{Enter}");
    await act(async () => puts[0]!(Response.json({ updatedAt: "2026-09-11T12:00:01.000Z" })));
    expect(syncCalls()).toHaveLength(0);
    await waitFor(() => expect(puts).toHaveLength(2));
    await act(async () => puts[1]!(Response.json({ updatedAt: "2026-09-11T12:00:02.000Z" })));
    await waitFor(() => expect(syncCalls()).toHaveLength(1));
  });

  it("does not ask while typing between saves", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    await user.type(name(), "abc");
    expect(syncCalls()).toHaveLength(0);
    expect(trigger("Republish")).toBeInTheDocument();
  });

  it("does not ask for changes that leave the document alone", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    name().focus();
    await user.keyboard("{Meta>}z{/Meta}");
    await user.tab();
    await user.tab();
    fireEvent(window, new Event("pagehide"));
    expect(syncCalls()).toHaveLength(0);
    expect(trigger("Republish")).toBeInTheDocument();
  });

  it("asks again after a restore succeeds", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ sync: "ahead" });
    renderBuilder({ state: "archived", url: URL });
    await user.click(screen.getByRole("button", { name: "Archived" }));
    await user.click(screen.getByRole("menuitem", { name: "Restore" }));
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(1);
  });

  it.each([
    ["a draft cat", { state: "draft", url: null } as Publication],
    ["an archived cat", { state: "archived", url: URL } as Publication],
  ])("never asks for %s", async (_label, publication) => {
    const user = userEvent.setup();
    renderBuilder(publication);
    await saveAnEdit(user, "x");
    await waitFor(() =>
      expect(fetchSpy.mock.calls.map(([u]) => String(u))).toContain("/api/profiles/abcdefgh/draft"),
    );
    await act(async () => {});
    expect(syncCalls()).toHaveLength(0);
  });

  it("shows plain Publish and no clay dot for a cat never published (US1.5, US1.6)", () => {
    const { container } = renderBuilder({ state: "draft", url: null });
    expect(trigger("Publish")).toBeInTheDocument();
    expect(container.querySelector(".bg-clay")).toBeNull();
  });
});

describe("races and failures", () => {
  it("lets the newest answer win when an older one lands late", async () => {
    const user = userEvent.setup();
    onSync = hold;
    renderBuilder();
    await saveAnEdit(user, "a");
    await waitFor(() => expect(held).toHaveLength(1));
    await saveAnEdit(user, "b");
    await waitFor(() => expect(held).toHaveLength(2));
    await act(async () => held[1]!.answer(Response.json({ sync: "ahead" })));
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    await act(async () => held[0]!.answer(Response.json({ sync: "in_sync" })));
    expect(trigger("Republish")).toBeInTheDocument();
    expect(trigger("Published")).toBeNull();
  });

  it("aborts the question in flight when a newer one starts", async () => {
    const user = userEvent.setup();
    onSync = hold;
    renderBuilder();
    await saveAnEdit(user, "a");
    await waitFor(() => expect(held).toHaveLength(1));
    expect(held[0]!.signal?.aborted).toBe(false);
    await saveAnEdit(user, "b");
    await waitFor(() => expect(held).toHaveLength(2));
    expect(held[0]!.signal?.aborted).toBe(true);
    expect(held[1]!.signal?.aborted).toBe(false);
  });

  it.each<[string, () => Promise<Response>]>([
    ["a non-200", async () => Response.json({ error: { code: "internal" } }, { status: 500 })],
    ["a network error", async () => Promise.reject(new TypeError("network"))],
    ["a body that fails the schema", async () => Response.json({ sync: "maybe" })],
    ["an abort", async () => Promise.reject(new DOMException("aborted", "AbortError"))],
  ])("turns %s into today's look with no message (FR-015)", async (_label, answer) => {
    const user = userEvent.setup();
    onSync = answer;
    renderBuilder(LIVE, "ahead");
    expect(trigger("Republish")).toBeInTheDocument();
    await saveAnEdit(user, "x");
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/sync|couldn't|failed|error/i)?.textContent).toBeUndefined();
  });

  it("keeps the last known value while offline, and catches up after the retry save", async () => {
    const user = userEvent.setup();
    const online = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    let putsFail = true;
    fetchSpy.mockImplementation(async (input, init) => {
      if (String(input).endsWith("/sync")) return onSync(init);
      if (putsFail) throw new TypeError("offline");
      stamp += 1;
      return Response.json({
        updatedAt: new Date(Date.UTC(2026, 8, 11, 12, 0, stamp)).toISOString(),
      });
    });
    onSync = async () => {
      throw new TypeError("offline");
    };
    renderBuilder(LIVE, "ahead");
    await saveAnEdit(user, "{Backspace}");
    await screen.findAllByText(/Couldn't save|offline/i);
    expect(trigger("Republish")).toBeInTheDocument();
    putsFail = false;
    onSync = async () => Response.json({ sync: "in_sync" });
    online.mockReturnValue(true);
    fireEvent(window, new Event("online"));
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
  });

  it("keeps the last known value when a question fails while the browser is offline", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    onSync = async () => {
      throw new TypeError("offline");
    };
    renderBuilder(LIVE, "ahead");
    await saveAnEdit(user, "x");
    await waitFor(() => expect(syncCalls()).toHaveLength(1));
    await act(async () => {});
    expect(trigger("Republish")).toBeInTheDocument();
  });

  it("ignores a late answer after the builder is gone, and aborts the question", async () => {
    const user = userEvent.setup();
    onSync = hold;
    const view = renderBuilder();
    await saveAnEdit(user, "x");
    await waitFor(() => expect(held).toHaveLength(1));
    view.unmount();
    expect(held[0]!.signal?.aborted).toBe(true);
    await act(async () => held[0]!.answer(Response.json({ sync: "ahead" })));
    expect(screen.queryByRole("button", { name: "Republish" })).toBeNull();
  });
});

describe("publishing", () => {
  async function republish(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: /^(Published|Republish)$/ }));
    await user.click(screen.getByRole("menuitem", { name: "Republish" }));
  }

  it("ignores a slow check that answers ahead only after the publish succeeded", async () => {
    const user = userEvent.setup();
    onSync = hold;
    renderBuilder();
    await saveAnEdit(user, "x");
    await waitFor(() => expect(held).toHaveLength(1));
    await republish(user);
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    await act(async () => held[0]!.answer(Response.json({ sync: "ahead" })));
    expect(trigger("Published")).toBeInTheDocument();
    expect(trigger("Republish")).toBeNull();
  });

  it("goes in sync with no question when nothing changed since the flush", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    await republish(user);
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(0);
  });

  it("asks again when the document changed while the publish ran, and shows ahead", async () => {
    const user = userEvent.setup();
    let finish: (result: PublishActionResult) => void = () => {};
    actions.publish.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    onSync = async () => Response.json({ sync: "ahead" });
    renderBuilder(LIVE, "in_sync");
    await republish(user);
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    await user.type(name(), "x{Enter}");
    await act(async () => finish({ ok: true, url: URL, warnings: [] }));
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(1);
  });

  it.each<[string, PublishActionResult]>([
    ["fails", { ok: false, error: { code: "internal", message: "Publishing failed." } }],
    [
      "is refused",
      {
        ok: false,
        error: { code: "refused", message: "One thing missing." },
        problems: ["The bio is empty."],
      },
    ],
  ])("keeps Republish when the republish %s", async (_label, result) => {
    const user = userEvent.setup();
    actions.publish.mockResolvedValue(result);
    renderBuilder(LIVE, "ahead");
    await republish(user);
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(trigger("Republish")).toBeInTheDocument();
    if ("problems" in result) await screen.findByRole("alert");
    else expect(await screen.findByText("Publishing failed.")).toBeInTheDocument();
  });

  it("hides the signal on unpublish, and publishing again is in sync", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    await user.click(screen.getByRole("button", { name: "Republish" }));
    await user.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    await user.click(screen.getByRole("button", { name: "Move to draft" }));
    await user.click(await screen.findByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    expect(trigger("Republish")).toBeNull();
  });

  it("hides the signal on archive without saying the page is up to date", async () => {
    const user = userEvent.setup();
    renderBuilder(LIVE, "ahead");
    await user.click(screen.getByRole("button", { name: "Republish" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    const dialog = screen.getByRole("dialog", { name: "Archive Charlotte?" });
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    expect(await screen.findByRole("button", { name: "Archived" })).toBeInTheDocument();
    expect(trigger("Republish")).toBeNull();
    expect(screen.queryByText(UP_TO_DATE)).toBeNull();
  });
});

describe("review fixes", () => {
  it("shows Republish after publish then undo back to the document the page opened with", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ sync: "ahead" });
    renderBuilder({ state: "draft", url: null });
    await user.type(name(), "x{Enter}");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await act(async () => {
      fireEvent(window, new Event("pagehide"));
    });
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
  });

  it("asks again when the connection comes back after a check that failed", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ error: {} }, { status: 500 });
    renderBuilder();
    await saveAnEdit(user, "x");
    await waitFor(() => expect(syncCalls()).toHaveLength(1));
    onSync = async () => Response.json({ sync: "ahead" });
    await act(async () => {
      fireEvent(window, new Event("online"));
    });
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(2);
  });
});

// A photo's record (focal point, description, trim, upload, enhance) is not in the draft, so
// the library's list of records is the trigger (US2; research R3): a new list asks once.
describe("photo edits", () => {
  /** Opens the photo's card and saves the focal point one step right (or back to centre). */
  async function moveFocal(user: ReturnType<typeof userEvent.setup>, reset = false) {
    const rail = within(screen.getAllByRole("complementary", { name: "Media" })[0]!);
    if (rail.queryByRole("button", { name: "Focal point" }) === null) {
      await user.click(rail.getByRole("button", { name: CAT_NAME }));
    }
    await user.click(rail.getByRole("button", { name: "Focal point" }));
    const dialog = screen.getByRole("dialog");
    if (reset) await user.click(within(dialog).getByRole("button", { name: "Reset to centre" }));
    else {
      within(dialog).getByRole("button", { name: "Focal point" }).focus();
      await user.keyboard("{ArrowRight}");
    }
    await user.click(within(dialog).getByRole("button", { name: "Save focal point" }));
  }
  const moved = { ...CAT, focal: { x: 51, y: 50 } };

  it("asks once after a focal change and shows Republish with no draft save (US2.1)", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ sync: "ahead" });
    media.setFocalPoint.mockResolvedValue({ ok: true, asset: moved });
    renderBuilder(LIVE, "in_sync", [CAT]);
    await moveFocal(user);
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(1);
    const draftSaves = fetchSpy.mock.calls.filter(([url]) => String(url).endsWith("/draft"));
    expect(draftSaves).toHaveLength(0);
  });

  it("asks again when a photo was edited while the publish ran, never a false Published", async () => {
    const user = userEvent.setup();
    let finish: (result: PublishActionResult) => void = () => {};
    actions.publish.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    media.setFocalPoint.mockResolvedValue({ ok: true, asset: moved });
    onSync = hold;
    renderBuilder(LIVE, "ahead", [CAT]);
    await user.click(screen.getByRole("button", { name: "Republish" }));
    await user.click(screen.getByRole("menuitem", { name: "Republish" }));
    await waitFor(() => expect(actions.publish).toHaveBeenCalledTimes(1));
    await moveFocal(user);
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => finish({ ok: true, url: URL, warnings: [] }));
    expect(trigger("Published")).toBeNull();
    await waitFor(() => expect(held).toHaveLength(2));
    await act(async () => held[1]!.answer(Response.json({ sync: "ahead" })));
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
  });

  it("goes back to Published when the focal point is changed back (US2.4)", async () => {
    const user = userEvent.setup();
    media.setFocalPoint.mockResolvedValueOnce({ ok: true, asset: moved });
    media.setFocalPoint.mockResolvedValueOnce({ ok: true, asset: CAT });
    renderBuilder(LIVE, "in_sync", [CAT]);
    onSync = async () => Response.json({ sync: "ahead" });
    await moveFocal(user);
    expect(await screen.findByRole("button", { name: "Republish" })).toBeInTheDocument();
    onSync = async () => Response.json({ sync: "in_sync" });
    await moveFocal(user, true);
    expect(await screen.findByRole("button", { name: "Published" })).toBeInTheDocument();
    expect(syncCalls()).toHaveLength(2);
  });

  it("stays Published for a photo that is on no section (US2.5)", async () => {
    const user = userEvent.setup();
    media.setFocalPoint.mockResolvedValue({ ok: true, asset: moved });
    renderBuilder(LIVE, "in_sync", [CAT]);
    await moveFocal(user);
    await waitFor(() => expect(syncCalls()).toHaveLength(1));
    await act(async () => {});
    expect(trigger("Published")).toBeInTheDocument();
    expect(trigger("Republish")).toBeNull();
  });

  it("asks nothing and changes nothing when the edit is refused or never saved (US2.6)", async () => {
    const user = userEvent.setup();
    onSync = async () => Response.json({ sync: "ahead" });
    media.setFocalPoint.mockResolvedValueOnce({
      ok: false,
      error: { code: "invalid", message: "No." },
    });
    renderBuilder(LIVE, "in_sync", [CAT]);
    await moveFocal(user);
    await act(async () => {});
    expect(media.setFocalPoint).toHaveBeenCalledTimes(1);
    media.setFocalPoint.mockRejectedValueOnce(new Error("offline"));
    // The sheet stays open after a refusal; saving again fails to reach the server.
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Save focal point" }),
    );
    await act(async () => {});
    expect(media.setFocalPoint).toHaveBeenCalledTimes(2);
    expect(syncCalls()).toHaveLength(0);
    expect(trigger("Published")).toBeInTheDocument();
  });

  it.each([
    ["a draft cat", { state: "draft", url: null } as Publication],
    ["an archived cat", { state: "archived", url: URL } as Publication],
  ])("never asks after a photo edit for %s", async (_label, publication) => {
    const user = userEvent.setup();
    media.setFocalPoint.mockResolvedValue({ ok: true, asset: moved });
    renderBuilder(publication, undefined, [CAT]);
    await moveFocal(user);
    await act(async () => {});
    expect(media.setFocalPoint).toHaveBeenCalledTimes(1);
    expect(syncCalls()).toHaveLength(0);
  });

  it("does not ask when the page only opened with its photos", async () => {
    renderBuilder(LIVE, "in_sync", [CAT]);
    await act(async () => {});
    expect(syncCalls()).toHaveLength(0);
  });
});
