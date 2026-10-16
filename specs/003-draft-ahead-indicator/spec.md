# Feature Specification: Draft-Ahead-of-Published Indicator

**Feature Branch**: `003-draft-ahead-indicator`

**Created**: 2026-10-16

**Status**: Draft

**Input**: User description: "Show when a cat's draft is ahead of what is published. Today nothing
compares the draft to the live page, so a volunteer can change things that only reach the live page
after a republish (a photo's focal point, a photo's description, a video trim, text, block order) and
has no way to tell. Define 'ahead' as: republishing right now would produce a different live page than
the one published. When the draft is ahead, the topbar publish button changes from 'Live' (phone) /
'Published' (desktop) to 'Republish' with a clay-colored dot; when in sync it stays as it is today.
Do this on both the phone topbar and the desktop topbar, and add a small 'changes not live' marker
beside the LIVE badge on each profile list card."

## Overview

A volunteer edits a cat that is already live. The edits are saved to a working copy (the
**draft**), but the public page does not change until the volunteer republishes. That is the
right rule (spec 001, FR-055 and FR-056). The problem is that nothing says which side is newer.
"Draft saved 4s ago" only says the draft reached the server. The "Live" and "Published" button
looks the same whether the live page is up to date or weeks behind.

It is worse for photo edits. A photo's focal point (the spot a crop stays centred on), its
description, and a video's trim are kept with the photo, not with the page layout. Changing one
shows up at once in the builder preview, but not on the live page until a republish, and nothing
on screen hints at that gap. A volunteer can fix a badly cropped hero photo, see it look right in
the preview, close the builder, and leave the public page unchanged.

This feature adds one clear signal: **the draft is ahead of what is published.** When it is, the
publish button on the topbar says **Republish** and carries a clay-colored dot. When the live page
is up to date, the button looks exactly as it does today. The profile list marks cats whose
changes are not live. The signal is judged by one rule: *would republishing right now produce a
different live page?*

## Design Direction

Settled in the brainstorm of 2026-10-16:

- **Phone topbar.** The compact publish button reads "Live" when in sync. When the draft is ahead
  it reads "Republish" with a clay dot in place of the blue dot. Always visible; no extra row,
  banner, or menu step.
- **Desktop topbar.** Same rule: "Published" with a blue dot when in sync, "Republish" with a clay
  dot when ahead.
- **Profile list.** Each live cat's card keeps its LIVE badge and gains a small "changes not live"
  marker beside it when the draft is ahead. Cats in sync look as they do today.
- **Clay** is the product's existing "needs attention" color (already used for the "unfinished"
  badge and for save errors). No new color is introduced.
- **Tap behavior.** Tapping the button opens the same publish menu as today. When ahead, the menu
  opens with the note "Your latest changes aren't live yet." and Republish first. Nothing is
  published by the tap alone.
- **Not color alone.** The word changes ("Republish") as well as the dot, and the state is
  announced to screen readers.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See on the topbar that edits are not live yet (Priority: P1)

A volunteer opens a live cat's profile in the builder, on a phone or a computer, and changes the
bio. The publish button on the topbar changes from "Live" or "Published" to "Republish" with a
clay dot. They republish, and the button goes back to "Live" or "Published" with the blue dot.

**Why this priority**: This is the whole point of the feature. Without it the volunteer cannot
tell whether the public page has their latest work.

**Independent Test**: Open a live cat, confirm the button shows the in-sync look. Change any text,
wait for the save, and confirm the button shows "Republish" with a clay dot. Republish and confirm
it returns to the in-sync look. Repeat at phone width and at desktop width.

**Acceptance Scenarios**:

1. **Given** a live cat whose draft matches the live page, **When** the builder opens, **Then** the
   publish button shows today's in-sync look ("Live" on a phone, "Published" on a computer) with
   the blue dot.
2. **Given** that cat, **When** the volunteer changes the bio and the draft saves, **Then** the
   publish button reads "Republish" with a clay dot.
3. **Given** the button reads "Republish", **When** the volunteer republishes successfully,
   **Then** the button returns to the in-sync look without a page reload.
4. **Given** the volunteer changes the bio and then changes it back to exactly what is live,
   **When** the draft saves, **Then** the button shows the in-sync look again.
5. **Given** a cat that has never been published, **When** the volunteer edits it, **Then** the
   topbar behaves as it does today ("Publish"); no "Republish" or clay-dot signal appears.
6. **Given** an archived cat, **When** the volunteer edits it, **Then** the archived look stays
   and no "Republish" signal appears.
7. **Given** the button reads "Republish", **When** the volunteer taps it, **Then** the publish
   menu opens (nothing is republished yet) with the note "Your latest changes aren't live yet."
   and Republish listed first, followed by the same actions as today.

---

### User Story 2 - Photo edits count too (Priority: P1)

A volunteer changes the focal point of a live cat's hero photo. The builder preview looks right,
and the topbar button changes to "Republish" with a clay dot. The same happens after rewriting a
photo's description or trimming a video. Until they republish, the public page still shows the
old crop.

**Why this priority**: This is the gap that was noticed. Photo-record edits do not touch the
draft and are the easiest to forget, so they are the ones that most need the signal.

**Independent Test**: Open a live cat in sync. Move a used photo's focal point, and confirm the
button reads "Republish" with a clay dot without any other edit. Republish and confirm it clears.
Repeat for a photo's description and a video's trim.

**Acceptance Scenarios**:

1. **Given** a live cat in sync, **When** the volunteer changes the focal point of a photo that
   appears on the page, **Then** the button reads "Republish" with a clay dot.
2. **Given** a live cat in sync, **When** the volunteer rewrites the description (alt text) of a
   photo that appears on the page, **Then** the button reads "Republish" with a clay dot.
3. **Given** a live cat in sync, **When** the volunteer trims or untrims a video that appears on
   the page, **Then** the button reads "Republish" with a clay dot.
4. **Given** the volunteer moved a focal point and the button reads "Republish", **When** they move
   it back to exactly where it was, **Then** the button returns to the in-sync look.
5. **Given** a live cat in sync, **When** the volunteer edits a photo that is in their library
   but does not appear on the page, **Then** the button stays in the in-sync look, because the
   live page would not change.
6. **Given** a photo edit is refused or fails to save, **When** the error is shown, **Then** the
   button does not change to "Republish".

---

### User Story 3 - Spot cats with changes not live in the list (Priority: P2)

A volunteer opens the profile list at the end of a shift and wants to know which live cats still
have changes waiting to be republished. Each such card shows a small "changes not live" marker
beside the LIVE badge. Cards that are in sync, drafts, and archived cats look as they do today.

**Why this priority**: It saves opening every cat to check, but the topbar signal (stories 1 and 2)
already prevents the main mistake, so this is a convenience on top.

**Independent Test**: With three live cats, make a change to one and leave the others alone. Open
the list and confirm only that cat has the marker. Republish it and confirm the marker goes.

**Acceptance Scenarios**:

1. **Given** three live cats and one has changes not live, **When** the volunteer opens the list,
   **Then** only that cat's card shows "changes not live" beside its LIVE badge.
2. **Given** that card, **When** the volunteer republishes that cat and returns to the list,
   **Then** the marker is gone.
3. **Given** a draft cat or an archived cat with edits, **When** the list is shown, **Then** its
   card has no "changes not live" marker.
4. **Given** a list with many live cats, **When** it opens, **Then** it appears about as fast as it
   does today (see SC-005).

---

### Edge Cases

- **Edit still saving.** A text edit counts once the draft has saved. Between a keystroke and the
  save the button does not change, and the existing "Saving draft" signal still covers that gap.
  A photo edit counts once its save is confirmed.
- **Offline.** While the builder is offline, the button shows the last state it knew. After
  reconnecting and syncing, it is brought up to date.
- **Republish fails.** The button stays "Republish" and the existing error is shown as today.
- **Two tabs or two people.** If another tab or person republishes or edits the same cat, this
  tab's button is correct again the next time it reloads or saves; it is not required to update
  live across tabs.
- **Profile published before this feature.** It is judged exactly like any other live cat, by
  comparing against the live page itself (FR-016). Nothing needs migrating and no cat needs a
  republish to be judged correctly.
- **Saving with no real change.** Every save refreshes the draft's last-saved time. That alone
  must never show "Republish" (FR-020).
- **The check cannot be completed** (for example the live copy cannot be read). The topbar shows
  today's look, editing and publishing are never blocked, and the list shows no marker for that
  cat. It never claims "Republish" without knowing.
- **Republishing would be refused right now** (for example a photo is still processing or has no
  description). The parts that can still be compared are compared. If the page's own content
  (text, blocks, styling) already differs from the live page, the cat is ahead and the button reads
  "Republish"; tapping it explains the refusal in today's words (FR-021). If that content is the
  same and only the photo details cannot be built, the state is unknown and the topbar shows
  today's look (FR-015).
- **Changes that do not change the live page.** Opening and closing a block's editor, selecting
  things, undo history, and the "Draft saved" time stamp do not make the draft "ahead" by
  themselves. Only a difference in what the live page would contain does.
- **Undo.** If undo brings the draft back to exactly what is live, the button returns to the
  in-sync look.
- **Unpublish, then publish again.** After unpublishing, the cat is a draft with no signal. After
  publishing again, it is in sync.
- **Restore from archive.** The signal follows the cat's state after restoring, by the same rules.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST decide that a live cat's draft is **ahead** exactly when
  republishing right now would produce a live page that differs from the one currently published,
  and MUST treat the draft as **in sync** otherwise.
- **FR-002**: A change to the page's text, blocks, block order, or styling MUST be able to put the
  draft ahead.
- **FR-003**: A change to a photo's focal point, a photo's description, a video's trim, or the
  picture itself (an enhanced, reverted, or replaced photo) MUST be able to put the draft ahead,
  even though those changes are kept with the photo and not with the page layout.
- **FR-004**: A change to media that does not appear on the page MUST NOT put the draft ahead,
  because the live page would not change.
- **FR-005**: Undoing or reverting a change so the draft again matches the live page MUST return
  the state to in sync.
- **FR-006**: On the builder's topbar, at phone width and at desktop width, when the cat is live
  and the draft is ahead, the publish button MUST read "Republish" and show a clay-colored dot.
- **FR-007**: On the builder's topbar, when the cat is live and the draft is in sync, the publish
  button MUST look and read exactly as it does today ("Live" at phone width, "Published" at
  desktop width, with the blue dot).
- **FR-008**: The "Republish" signal MUST NOT rely on color alone: the changed label MUST carry the
  meaning, and the state MUST be announced to assistive technology.
- **FR-009**: Tapping the publish button MUST open the same publish menu as today, whether the
  draft is ahead or in sync, with the same actions. It MUST NOT republish by itself. When the draft
  is ahead, the menu MUST open with a short note in plain words, "Your latest changes aren't live
  yet.", and MUST list Republish first.
- **FR-010**: Each live cat's card in the profile list MUST show a small "changes not live"
  marker beside its LIVE badge when the draft is ahead, and MUST look as it does today when in sync.
- **FR-011**: Draft, never-published, and archived cats MUST NOT show the "Republish" signal or the
  "changes not live" marker.
- **FR-012**: The state MUST be evaluated when the builder opens, after each draft save, and after
  each photo edit is confirmed saved, and the topbar MUST reflect the result without a page reload.
- **FR-013**: After a successful republish, the topbar and the list MUST show the cat as in sync.
- **FR-014**: The system MUST NOT publish, republish, or change the live page as a result of
  detecting that the draft is ahead. Publishing stays an explicit action by the volunteer
  (spec 001, FR-056).
- **FR-015**: If the system cannot determine whether the draft is ahead, it MUST fall back to
  today's look, MUST NOT block editing or publishing, and MUST NOT show a false "Republish".
- **FR-016**: Every live cat, including one published before this feature existed, MUST be judged
  by the same rule from the first day, with no need to republish it first. Whatever the system
  compares against MUST be the live page as it is actually published, not a record kept on the
  side that older cats would lack.
- **FR-020**: Bookkeeping that changes without changing what a visitor sees or what the page
  carries, such as the draft's last-saved time or the time of the last publish, MUST NOT by itself
  make the draft ahead. Saving a draft with no real change leaves a live cat in sync.
- **FR-021**: When republishing would be refused, the system MUST still show the draft as ahead if
  the page's own content already differs from the live page, and MUST NOT turn that refusal into a
  silent "in sync".
- **FR-017**: The existing "Draft saved Ns ago" line and the existing save, saving, error, and
  offline states MUST remain unchanged.
- **FR-018**: The "Republish" label MUST fit the phone topbar at the narrowest supported phone
  width without crowding or hiding the other topbar controls.
- **FR-019**: The new states MUST meet WCAG 2.1 Level AA: sufficient contrast for the clay dot and
  label against the topbar and the card, a visible keyboard focus, and a text alternative for the
  list marker.

### Key Entities *(include if feature involves data)*

- **Draft**: the volunteer's working copy of a cat, plus the photo records it uses (focal point,
  description, trim). What republishing would turn into the live page.
- **Published page**: the public copy created by the last publish. It stays unchanged until the
  next publish. It is also what the draft is compared against (FR-016).
- **Sync state**: for a live cat, either *in sync* (republishing would change nothing) or *ahead*
  (republishing would change the live page), or *unknown* when it cannot be told. Not stored for
  drafts, never-published cats, or archived cats.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For each kind of change named in FR-002 and FR-003 (text, block order, styling,
  focal point, photo description, video trim), a volunteer sees "Republish" within 2 seconds of the
  change being saved, in 100% of test runs at both phone and desktop width.
- **SC-002**: Right after a successful publish, and on opening a cat that was just published,
  "Republish" is shown in 0 cases (no false alarms), and the in-sync look returns within 2 seconds.
- **SC-003**: A volunteer who has moved a focal point on a live cat can state, from the topbar
  alone and without opening any menu, that the public page does not yet have the change.
- **SC-004**: With a mix of in-sync and ahead cats, the profile list marks exactly the ahead cats:
  no missing marker and no extra marker across the test set.
- **SC-005**: Opening the profile list with 50 live cats takes no more than 1 second longer than it
  does today.
- **SC-006**: The "Republish" topbar button is fully visible and tappable at 360 px width, with
  every other topbar control still reachable.
- **SC-007**: Every state added by this feature passes the project's accessibility checks
  (contrast, keyboard path, announced state).

## Assumptions

- "The live page" means everything the public page carries, including the photo details baked in
  at publish time. The comparison is about content a visitor could see or that the page carries,
  not about internal timestamps.
- A text edit counts as a change once the draft has saved; between keystroke and save, the
  existing "Saving draft" signal covers the gap.
- Cross-tab or cross-person live updating is not required; reload or the next save is enough.
- "Republish" on the button reuses the existing publish action and its existing confirmation,
  progress, and error behavior.
- The phone label is "Republish" at the narrowest supported width. If it does not fit, the plan
  may shorten it only if it stays understandable (FR-018).
- The profile list may compute the marker by a cheaper route than the full builder check. This is
  a question for the plan, constrained by FR-001 (same rule) and SC-005 (speed).
- **Out of scope**: moving the focal point (or other photo details) into the draft; showing a
  diff or list of what changed; changing the "Draft saved Ns ago" line; automatic publishing; live
  updates across tabs; notifications outside the builder and the list; teaching the AI helper
  (CATalyst) about the draft-ahead state. The helper's edits go into the draft like any other, so
  the topbar signal covers them, and it still never publishes (constitution, Principle VIII).
- Depends on the existing publish model (spec 001, FR-055 to FR-060), the existing topbar and
  publish menu, the existing profile list, and the existing "clay" attention color.

## Brainstorm Log

### 2026-10-16

Questions asked one at a time; each answer was folded into the spec above.

- **Cats published before this feature.** Publishing writes the live file as the draft plus
  `publishedAt`, a slug and the photo details, so "what republishing would build" can be compared
  with the live file directly. No stored fingerprint is needed, and older cats are judged exactly
  from day one. *Decision: judge exactly.* Tightened FR-016; removed the "Publish record" entity and
  the "in sync until next publish" fallback.
- **Last-saved time on every save.** The draft carries an `updatedAt` that changes on every save, so
  a naive comparison would show a false "Republish" after any save. *Added FR-020* (bookkeeping
  fields never count) and an edge case. The tests should include a save with no real change.
- **Republishing would be refused** (photo still processing, no description). *Decision: show
  "Republish" whenever the page's own content differs; fall back to today's look only when the
  content matches and just the photo details cannot be built.* Added FR-021 and rewrote the edge case.
- **Tap on the "Republish" button.** *Decision: opens the same menu as today*, with the note "Your
  latest changes aren't live yet." and Republish first. Nothing is published by one tap. Rewrote
  FR-009, acceptance scenario 7 of story 1, and the design direction.
- **Photo replacements.** Enhanced, reverted, and replaced pictures also change what is live.
  FR-003 now names them, not just focal point, description and trim.
- **Helper (CATalyst).** Deliberately out of scope; its edits land in the draft, so the topbar
  signal already covers them.
- **For the plan, not decided here:** how the profile list gets its marker for many cats within
  SC-005 (a cheaper route is allowed if it follows the same rule as FR-001); whether the label
  "Republish" fits at 360 px (to be checked in a real browser, per FR-018).
