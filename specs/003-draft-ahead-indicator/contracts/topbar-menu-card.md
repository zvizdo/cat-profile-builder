# Contract: Topbar button, publish menu, list card

What a person sees and hears in each state. The component tests assert every row;
`tests/e2e/draft-ahead.spec.ts` asserts the layout rows in a real browser.

The only input the components read is `publishing.ahead` (`true` only when the cat is live and the
sync state is `ahead`) plus today's `publication.state`. `unknown` and `in_sync` look identical.

## Topbar publish button

| Cat state | Sync | Phone label | Desktop label | Dot |
|---|---|---|---|---|
| draft | any | `Publish` (unchanged) | `Publish` (unchanged) | none |
| live | `in_sync` or `unknown` | `Live` | `Published` | blue (`bg-blue`), as today |
| live | `ahead` | `Republish` | `Republish` | clay (`bg-clay`) |
| archived | any | `Archived` | `Archived` | grey (`bg-meta`), as today |

- The dot stays `aria-hidden`, 6 px, `rounded-pill`, as today. The **word** carries the meaning.
- Same element, same classes, same `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`,
  `aria-disabled` while busy. Only the label text and the dot class change.
- `aria-describedby` on the trigger points to a visually hidden element holding
  `Your latest changes aren't live yet.` while `ahead` (nothing when not).
- A sibling visually hidden element with `aria-live="polite"` (no `role`) holds a sentence
  **only after a change of state**: `Your latest changes aren't live yet.` when it becomes ahead,
  `Your page is up to date.` when it returns to in sync. It is empty on first paint and after a
  save that changed nothing.
- Focus ring, hover and busy behaviour: unchanged (secondary `Button`).
- Phone: the trigger stays `shrink-0`; the cat's name is the only thing that gives up width.
  Acceptance at 360 px: all six bar controls fully inside the viewport, each tappable control
  at least 44 px, no horizontal page scroll (FR-018, SC-006). See research R6 for the open
  measurement and the decision rule.
- Clay on the topbar's white: 5.37:1 (needs 3:1 for the dot).

## Publish menu (opened by the trigger)

The menu's accessible name stays `Live` / `Published` / `Archived` (the in-sync word), so the
trigger's name carries the news and the menu keeps one stable name.

| Sync | First paragraph | Items, in order |
|---|---|---|
| `in_sync` / `unknown` | none (the phone's save line only, as today) | `View page`, `Republish`, `Unpublish`, `Archive` |
| `ahead` | `Your latest changes aren't live yet.` | `Republish`, `View page`, `Unpublish`, `Archive` |
| archived | unchanged | `Restore`, `Unpublish` |

- `PublishMenu` gains an `ahead` prop next to its existing `note`; with both, the ahead note is the first line and the phone save line sits below it.
- The note is plain text in the popover above the `menu` (same slot and style as the phone's save
  line, `PublishMenu.tsx:130-135`), not a menu item. On the phone it sits above the save line.
- Opening the menu runs nothing. Choosing `Republish` runs today's publish (contrast question,
  readiness list, toasts all as today). A refusal explains itself in today's words (FR-021).
- Keyboard path, unchanged and asserted: Enter or Space opens; focus lands on the first item
  (now `Republish` when ahead); ArrowDown/ArrowUp walk round; Home/End jump; Escape or Tab closes
  and returns focus to the trigger.
- While the helper is working, `Republish` is refused with today's sentence (`blocked`).

## List card

| Cat state | Sync | Corner of the photo | Link |
|---|---|---|---|
| live | `in_sync`, `unknown`, or not yet answered | `LIVE` badge only | named by the cat |
| live | `ahead` | `LIVE` badge, then the chip `changes not live` | named by the cat, `aria-describedby` → the chip |
| draft, archived | any | their badge only | unchanged |

- Chip: plain text `changes not live`, sentence case, `font-label` 11 px (the `reading`
  variant of `MonoLabel`), `bg-card`, `text-clay`, 1 px clay border, same radius as the `Badge` and **the same height**: the hairline is drawn inside the box so it adds no height (the Badge has no border); asserted by a bounding-box check. It has its own white ground because it sits over a photo. Clay on white 5.37:1.
- It sits beside the badge and wraps under it when the card is narrow (`flex flex-wrap gap-4`);
  cards are at least 220 px wide.
- It is text, not an icon, so there is no separate label to write; the link's `aria-describedby`
  makes a screen reader say it after the cat's name (FR-019).
- Appears only after `GET /api/profiles/sync` answers; the list is already painted by then. If the
  request fails nothing appears and nothing is said.
- The card link's focus outline is unchanged.

## Strings (in `publish-strings.ts`, tested in `tests/unit/ui/publish-strings.test.ts`)

| Name | Text |
|---|---|
| `AHEAD_NOTE` | `Your latest changes aren't live yet.` |
| `UP_TO_DATE` | `Your page is up to date.` |
| `CHANGES_NOT_LIVE` | `changes not live` |
| `REPUBLISH` (label) | `Republish` |
