# The settings page and its routes: the record

The dated record behind `.claude/rules/settings-page.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## Routes

- App-API surface conventions (aligned on com.melcloud): paths are
  kebab-case REST, `get*` for GET — except `is*` for a boolean GET —,
  `update*` for PUT, a business verb for POST (`logWebviewBoot` on
  `/boot-error`); `fetch*` in the webview is reserved
  for transport calls (`load*` reads the settings store). The
  auto-adjustment path is `/cooling/auto-adjustment` (the snake_case
  legacy alias was dropped by decision, 2026-07 — a cached pre-rename
  bundle now alerts on Apply until it refreshes). The com.melcloud
  grouping is `GET /devices/groups` only; an older com.melcloud reads
  as "no grouping" (the sanitizer's degradation path).
  `@olivierzal/homey-kit/settings` is the settings page's transport
  (error-first-callback SDK). The surface
  is test-pinned in two halves, one file each — extend BOTH when
  touching a route: `tests/unit/api-contract.test.ts` pins manifest
  ids ↔ handlers both ways plus the handlers' function type;
  `tests/unit/api-route-guards.test.ts` pins the call sites (every
  settings path literal must match a declared route). Both are now the
  kit's table-driven kernels: each file holds this app's table and the
  factory call, nothing else.

## The History and the log

- A device's name is for the History, never for the log. The History
  is shown to the person who named the device; the log is what a
  diagnostic report reproduces, and reports get pasted into public
  issues. The one line that names a device, `Reverting the temperature
failed:`, carries its Homey id (it carried `device.name` until
  2026-11-23, found when a com.melcloud report showed a device name on
  every device line of the twin apps).
- The History draws a row by its category: `pushToUI` files
  `error.<id>` under `error` and a plain id under itself, and the page
  falls back to the error row for a category its `categories` table
  does not know. That fallback is right for an app newer than the page
  a phone cached, and wrong for an event: `kept` was drawn as a failure
  from 2026-08-15 to 2026-11-22 for want of an entry. A message pushed
  plain needs its entry in that table; `tests/unit/settings.test.ts`
  derives the list (the `log` messages of the English source that no
  source pushes as `error.<id>`) and fails on a missing row.

## The dirty gate

- Dirty-gating: `createDirtyGate` (`@olivierzal/homey-kit/webview`) is
  the ONE primitive behind the
  Update/Refresh pair — never re-derive its invariant at a call site. The gate also freezes the gated
  fieldsets while a request is in flight (container `disabled` +
  `aria-busy`, so a control's own domain `disabled` survives the thaw):
  every success path rewrites the fields, so a mid-flight edit would be
  silently clobbered — pass every region the arming source reads through
  `fieldsetElements`. Arming comes from exactly ONE source, exclusive by
  type: baseline mode (`serialize`, a pure snapshot — never a
  request-body builder) or predicate mode (`isActionable`, no baseline
  at all; `markSaved` then only re-evaluates) — this app's single pair
  is baseline-mode. Disabled greying styles `button:disabled`
  generically, never a per-class list. The kit's own suite locks the
  behavior — a change to the gate is a kit release, adopted here by an
  exact-pin bump.
