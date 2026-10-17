import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaAsset } from "@/core/media/schema";
import type { ProfileDocument } from "@/core/profile/schema";
import type { SyncCheck, SyncState } from "@/core/profile/sync-state";
import { fetchSync } from "./sync-client";
import type { SaveState } from "./use-document";

// Whether the live page is behind the draft (feature 003, research R3; FR-012, FR-013,
// FR-015). It asks the server only after the draft has been saved, after a restore, or
// after an edit made during a publish; never on a timer, never while typing. One request
// is in flight at a time: a newer question aborts the older one, and an answer counts only
// if it belongs to the latest question. A question that fails is `unknown` (today's look)
// and says nothing, except offline, where the last known value stays.

interface Options {
  /** The cat's id, for the question. */
  id: string;
  /** The session's save state; a new `saved` value is the trigger. */
  save: SaveState;
  /** The session's working document. */
  doc: ProfileDocument;
  /** Whether the cat is live: only then is there anything to compare. */
  live: boolean;
  /**
   * The media library's records. A photo or clip edit changes the page without touching the
   * draft, so a new list while live is a trigger of its own (US2).
   */
  assets: readonly MediaAsset[];
  /** The server's answer from page load; `not_live` reads as `unknown`. */
  initial: SyncCheck;
}

/** What the builder needs from the hook. */
export interface DraftSync {
  /** The last known answer for a live cat. */
  sync: SyncState;
  /** Ask now (after a restore), for the document as it stands. */
  recheck: () => void;
  /** The document as it stands this render, to compare with after a publish's flush. */
  currentDoc: () => ProfileDocument;
  /**
   * A publish succeeded and sent `flushed`: drop any older question, then call the page in
   * sync if the document is still `flushed`, else ask again.
   */
  afterPublish: (flushed: ProfileDocument) => void;
}

// A saved document asks only if it differs from the one last asked about (or the one at
// open), so a save that changes nothing asks nothing.
function useSaveTrigger(o: {
  save: SaveState;
  doc: ProfileDocument;
  live: boolean;
  claim: (json: string) => boolean;
  check: () => void;
}) {
  const { save, doc, live, claim, check } = o;
  const seenSave = useRef(save);
  useEffect(() => {
    if (save === seenSave.current) return;
    seenSave.current = save;
    if (save.status !== "saved" || !live) return;
    if (claim(JSON.stringify(doc))) check();
  }, [save, doc, live, check, claim]);
}

// A new list of media records (focal point, description, trim, upload, enhance) asks once.
// The list only changes when an edit was stored, so a refused or failed edit asks nothing.
function useAssetTrigger(assets: readonly MediaAsset[], live: boolean, check: () => void) {
  const seen = useRef(assets);
  useEffect(() => {
    if (assets === seen.current) return;
    seen.current = assets;
    if (live) check();
  }, [assets, live, check]);
}

// One question in flight at a time: a newer one aborts the older, and only the latest
// question's answer is handed on.
function useLatestRequest(id: string, onAnswer: (answer: SyncCheck | null) => void) {
  const counter = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    counter.current += 1;
    controller.current?.abort();
  }, []);
  const check = useCallback(() => {
    cancel();
    const mine = counter.current;
    const own = new AbortController();
    controller.current = own;
    void fetchSync(id, own.signal).then((answer) => {
      if (mine === counter.current) onAnswer(answer);
    });
  }, [id, cancel, onAnswer]);
  return { check, cancel };
}

/** Keeps the answer to "is the live page behind the draft?" for one cat. */
export function useDraftSync({ id, save, doc, live, assets, initial }: Options): DraftSync {
  const [sync, setSync] = useState<SyncState>(initial === "not_live" ? "unknown" : initial);
  const latestDoc = useRef(doc);
  const [opened] = useState(() => JSON.stringify(doc));
  const asked = useRef<string | null>(null);
  const failed = useRef(false);

  const onAnswer = useCallback((answer: SyncCheck | null) => {
    // A failed question leaves nothing "asked", so the same document asks again.
    failed.current = answer === null;
    if (answer === null) asked.current = "";
    setSync((last) => {
      if (answer === null) return navigator.onLine ? "unknown" : last;
      return answer === "not_live" ? "unknown" : answer;
    });
  }, []);
  const { check, cancel } = useLatestRequest(id, onAnswer);
  const recheck = useCallback(() => {
    asked.current = "";
    check();
  }, [check]);

  useEffect(() => {
    latestDoc.current = doc;
  }, [doc]);
  useEffect(() => (live ? undefined : cancel()), [live, cancel]);
  useEffect(() => cancel, [cancel]);
  useEffect(() => {
    const again = () => failed.current && live && check();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [live, check]);
  const claim = useCallback(
    (json: string) => {
      if (json === (asked.current ?? opened)) return false;
      asked.current = json;
      return true;
    },
    [opened],
  );
  useSaveTrigger({ save, doc, live, claim, check });
  useAssetTrigger(assets, live, check);

  const afterPublish = useCallback(
    (flushed: ProfileDocument) => {
      cancel();
      asked.current = JSON.stringify(flushed);
      if (latestDoc.current === flushed) setSync("in_sync");
      else check();
    },
    [cancel, check],
  );

  return { sync, recheck, currentDoc: () => latestDoc.current, afterPublish };
}
