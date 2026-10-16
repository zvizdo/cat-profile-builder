"use client";
import { useState } from "react";
import { AHEAD_NOTE, UP_TO_DATE } from "./publish-strings";

// The words of the draft-ahead state (feature 003, contracts/topbar-menu-card.md), kept
// out of `PublishMenu` so that file stays small: the hidden description the trigger points
// at, the polite live region that speaks a change once, and the menu's lines of plain text.

/**
 * The visually hidden description the trigger's `aria-describedby` points at; it holds the
 * ahead sentence only while `ahead`, and renders nothing otherwise.
 */
export function AheadDescription({ id, ahead }: { id: string; ahead: boolean }) {
  return ahead ? (
    <span id={id} className="sr-only">
      {AHEAD_NOTE}
    </span>
  ) : null;
}

/**
 * A visually hidden polite live region (no `role`: the topbar's save line stays the one
 * status). It is empty on first paint and fills only when `ahead` changes — the ahead
 * sentence when it turns true, the up-to-date one when it turns false. It stays silent when the
 * change is only that the cat is no longer `live` (archived or unpublished).
 */
export function AheadAnnouncer({ ahead, live = true }: { ahead: boolean; live?: boolean }) {
  const [said, setSaid] = useState("");
  const [before, setBefore] = useState(ahead);
  if (before !== ahead) {
    setBefore(ahead);
    if (live) setSaid(ahead ? AHEAD_NOTE : UP_TO_DATE);
  }
  return (
    <span aria-live="polite" className="sr-only">
      {said}
    </span>
  );
}

const NOTE_CLASSES =
  "border-b border-line-panel px-12 pt-4 pb-8 font-label text-mono-label tracking-normal text-meta";

/**
 * The plain lines above the menu, in the popover and not items: the ahead sentence first,
 * then the phone's save line. Renders nothing when there is neither.
 */
export function MenuNotes({ ahead, note }: { ahead: boolean; note?: string }) {
  return (
    <>
      {ahead ? <p className={NOTE_CLASSES}>{AHEAD_NOTE}</p> : null}
      {note === undefined ? null : <p className={NOTE_CLASSES}>{note}</p>}
    </>
  );
}
