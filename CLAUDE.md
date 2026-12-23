# CLAUDE.md

Homey app extending com.melcloud with automatic cooling adjustment based
on an outdoor temperature source. ESM only. Two Node floors, never
confused: `engines` (`^22.23.0 || ^24.18.0 || >=26.4.0`, `.nvmrc` on
its lower bound) is the TOOLCHAIN floor, derived from the installed
tree the way configs derives its own; the DEVICE floor is the
manifest's `compatibility` (`>=12.9.0`, Athom's Node 22 boundary — see
the floor doctrine under Naming & authored-content conventions). It
talks to the MELCloud devices exclusively through the local Homey API
(`homey-api`) — device behavior is fixed in com.melcloud (sibling repo
with its own CLAUDE.md), never worked around here.

## Inter-app API dependency

This app has no npm dependency on the MELCloud stack — its real
dependency is WIRE-LEVEL, against whatever com.melcloud version is
installed alongside, and it is one-directional (com.melcloud never calls
back). The consumed surface, exhaustively:

- The app ids themselves carry the original submissions' typo, and it
  is LOAD-BEARING: this app is `com.mecloud.extension` and addresses
  the main app as `com.mecloud` (`MELCLOUD_APP_ID`, `app.mts`). A
  platform id cannot change without orphaning every install, so the
  store URLs keep the typo too (`https://homey.app/a/com.mecloud`,
  `https://homey.app/a/com.mecloud.extension`). Never "fix" the
  missing `l` anywhere — manifest, code or docs links (a README "fix"
  once turned all three store links into 404s; reverted, 2026-08).

- `GET /devices/groups` on com.melcloud's app API — the building
  grouping. The contract is DEGRADE, never fail: an absent route (older
  com.melcloud, app not installed) or an off-shape payload reads as "no
  grouping" (`to-device-groups.mts` sanitizes; the settings page falls
  back to one flat group). Never assume the route exists.
- The MELCloud devices themselves through `homey-api`
  (`HomeyAPIV3Local`): driver ids (`melcloud`, `home-melcloud`),
  capability ids (`target_temperature`, `thermostat_mode`,
  `measure_temperature`*), and `device.data.id` as the join key between
  Homey devices and `/devices/groups` entries — Classic serializes a
  NUMBER as string, Home a GUID, which is why joins go through
  `toJoinKey` (`group-devices.mts`) and nothing else; #1229 was exactly
  a join done another way.
- Per-device failures are reported and skipped (`#listenToDevice`), so
  one renamed capability cannot take the whole adjustment down.

Changing any of these on the com.melcloud side is a cross-repo change:
check this app the way byte-identical kernels are checked. The exact-pin
rule of the npm consumers has no equivalent here — the wire tolerates
version skew by design, which is why every consumed shape is sanitized
at entry.

## Commands

Run the FULL suite before any push — CI runs all of it:

- `npm run format` / `npm run format:fix` — prettier (eslint does NOT
  cover formatting).
- `npm run lint` / `npm run lint:fix` — ESLint (also lints CSS, HTML,
  JSON, YAML and Markdown via the language plugins).
- `npm run typecheck` — the native TypeScript 7 compiler, reached by its
  explicit path, `node ./node_modules/@typescript/native/bin/tsc`
  (`build` spells out the same path). Keep the path explicit. Not
  because a bare `tsc` runs the wrong compiler today: re-measured
  2026-11-22, in this tree and in fresh installs under npm 10.9.8 and
  11.20.0, `.bin/tsc` is the native 7.x compiler and `tsc6` the only
  shim of the TypeScript 6 compat package (it was the other way round
  when the layout was adopted, in August 2026). Two installed packages
  declare a `tsc` bin, `@typescript/native` and `@typescript/old` (the
  TypeScript 6 the compat package depends on), and npm gives the shim to
  one of them: the explicit path names the package the script means, so
  a layout change fails loudly instead of swapping the compiler behind
  the shim. The two compilers are npm aliases in `package.json`, the
  official TypeScript 6/7 side-by-side layout: `@typescript/native` is
  `typescript@7`, and the TS6 JS API continues as
  `@typescript/typescript6`, installed under the `typescript` name for
  tools with a `typescript` peer (typescript-eslint).
- `npm test` / `npm run test:coverage` — vitest; coverage is at 100%
  (branches included) across the whole tree — the settings page
  (happy-dom) and `scripts/bundle.mts` included; only the build output
  (`.homeybuild/**`) and the agent sessions' worktrees (`.claude/**`,
  whole checkouts of this repository) are excluded. Keep it there.
- `npm run build` — esbuild bundle (`scripts/bundle.mts`) + `tsc`
  emit, BOTH into `.homeybuild`. The Homey CLI runs `npm run build`
  when it detects TypeScript — but only AFTER its pre-process copy into
  `.homeybuild`, so the source tree stays sources-only and everything
  the package needs must be emitted there: tsc does it via `outDir`,
  and `bundle.mts` emits the settings bundles there too (its former
  source-tree outfiles landed too late to be copied — the com.melcloud
  #1404 root cause: store installs 404'd the bundles). The CLI's own
  build invocation is therefore sufficient for install, run, validate
  and publish alike; a standalone suite run (no `.homeybuild` page
  copy) still proves the bundles compile.
- Cache-busting `?v=` — a PACKAGE-TIME transform: `bundle.mts` hands
  the `.homeybuild` page copy to the kit's `stampPackagedPages`
  (`@olivierzal/homey-kit/node`), which stamps every local asset
  reference with a content hash (`?v=<hash>`) and emits the
  `webview-hashes.json` manifest, so phone webviews (which cache assets
  across app versions) refetch an asset exactly when its bytes change.
  The committed source HTML carries NO stamps — never hand-add a `?v=`
  there, and nothing needs re-committing when a settings source changes
  (the old re-stamp-and-commit dance is gone). Stamps exist only in the
  packaged app, within attribute/import reference contexts
  (`href="`/`src="`) — matched WHEREVER they appear, HTML comments
  included: a commented reference to a missing file fails the packaging
  pass, and one to a real file would be stamped by the builder yet
  invisible to the page-side DOM query, splitting the two identities
  into an endless refetch handshake. Delete a dead reference, never
  comment it out. The producer is strict on purpose: a page copy that
  exists but cannot be read rejects, a PARTIAL tree (some page copies
  present, some not) throws naming the missing entries, and a copy with
  no local reference to stamp throws too; only a tree with no copy at
  all (a standalone suite run) stamps nothing and emits no manifest.
  This one-page app cannot trip the partial-tree guard: its single
  mistyped `page` path reads as "no copy at all", which is why
  `bundle.test.ts` pins the path under the `settings` manifest key.
- `npm run homey:validate` — Homey validation at publish level; may
  rewrite files (locales), re-stage if it does.
- `npm run homey:start` — `homey app run --remote` for on-device testing.

Check real exit codes; never pipe a check's output through `tail`/`grep`
to judge success.

## Architecture

- `app.mts` — discovers the MELCloud AC devices (`ATA_DRIVER_IDS`
  matches BOTH dialects: Classic `melcloud` and MELCloud Home
  `home-melcloud`; the app id `com.mecloud` is a historical typo) and
  the temperature sensors, debounces device events, and owns the
  per-device `MELCloudListener`s plus the shared `OutdoorSource`
  registry.
- Device grouping — com.melcloud exposes `GET /devices/groups`
  (`[{ deviceIds, name }]`, one entry per MELCloud building, both
  dialects, sorted by name). The extension declares the
  `homey:app:com.mecloud` permission and calls the endpoint through
  `this.homey.api.getApiApp('com.mecloud')` when (re)loading devices.
  Any failure or off-shape payload (com.melcloud missing or too old)
  reads as "no grouping" (`null`, sanitized by
  `lib/to-device-groups.mts`) and the settings fall back to one row
  per device. The join key is `String(device.data.id)` — the MELCloud
  id com.melcloud writes at pairing (Classic numeric DeviceID, Home
  uuid); same-name buildings across dialects merge into one group —
  names compared trimmed and NFC-composed, letter case kept, the rule
  com.melcloud pairs them by — and
  unmatched devices trail in an unnamed group
  (`lib/group-devices.mts`). The settings UI renders ONE select per
  building and fans the pick out to every device of the group before
  the PUT; storage stays per device (`outdoorSources`), listeners
  unchanged.
- `listeners/` — instance-based. Each `MELCloudListener` is bound to an
  `OutdoorSource` (per-device setting): `CapabilityOutdoorSource` (a
  "deviceId:capabilityId" path watched through a capability instance) or
  the shared `WeatherOutdoorSource` default. Sources hold their cooling
  subscribers: watching starts with the first `attach` (single-flight —
  concurrent attaches await one start) and stops with the last `detach`.
  A listener judges its unit again once the source has answered: one
  that stopped cooling meanwhile, or was released, is left alone (until
  2026-12-23 it was adjusted in the mode it had gone to), and one that
  stopped and started again is listened to once.
  melcloud.mts only imports the source as a type — no runtime cycle.
- `settings/index.mts` — browser-side settings UI, bundled by esbuild
  into `settings/index.js` as a CLASSIC IIFE (`format: 'iife'`,
  `globalName: MELCloudWebview`), loaded via `<script defer src>` — NOT
  an ES module (mirrors com.melcloud). Only the JS module loader fails:
  `import()` / `<script type=module>` stall on a COLD webview open
  against Homey's local origin (the #1404 spinner), while classic
  resource fetches — the stylesheet, a classic `<script src>` — load
  cold. The HTML declares the docs' canonical global
  `function onHomeyReady(homey)` inline (it must exist at parse time),
  which polls `globalThis.MELCloudWebview` and calls its `start(homey)`.
  `defer` (as in com.melcloud) is the right fit for an app bundle that
  reads the DOM — ordered, after `<body>` parses, before
  DOMContentLoaded. The entry reads NOTHING of the document as it
  loads: its fixed elements and the gate over them are read on first
  use (`getPage`), which comes after `start` has asked whether the page
  is stale. The page a stale cache serves is an earlier version's, and
  a bundle that looked an element up while loading would die there on
  the first id that version lacked, before any refetch. This entry did
  so until 2026-11-21 (nine lookups and the gate at module top level,
  latent since no version had added an element they read); the class
  was found on com.melcloud 46.19.0, whose settings page read one new
  span before its own check, and the suite now boots a stale page that
  lacks an element. The poll's 10 s
  timeout still ends the overlay if the script failed to load. Init work is separately
  time-bounded (10 s) with `homey.ready()` in a `finally`; `start` is
  non-throwing by construction (failure alerts go through
  `fireAndForget`). `scripts/bundle.mts` stamps every local asset
  reference — inside an `href`/`src` attribute, HTML comments included
  (see the cache-busting bullet under Commands) — with a content hash (`?v=`) through the kit's `stampPackagedPages`:
  phone webviews cache assets across app versions. Never load the bundle as a STATIC `<script type=module>`:
  it stalls the whole boot on a cold open (shipped and reverted in
  com.melcloud, proven on-device there). Dynamic `import()` is merely
  unnecessary, not broken — its supposed Android fetch failures were
  com.melcloud #1404's missing-bundle 404s — but do not churn the
  loading mechanism without new on-device evidence: classic `defer`
  carries the bounded boot plus beacon. Phone webviews also cache the
  HTML ITSELF across
  app versions (proven on com.melcloud), so shipped bundle filenames are
  a COMPAT CONTRACT: `scripts/bundle.mts` builds the entry twice —
  `index.js` (IIFE) for the current HTML, `index.mjs` (ESM) for every
  cached ESM-era HTML, which is why the entry keeps `export const
start`. Never rename or drop a shipped bundle filename; add alongside. A second cache layer covers the HTML
  itself (phone webviews cache the page across app versions,
  force-close included): each bundle carries a freshness handshake —
  the page's identity is the document-order join of its `?v=` stamps (a CSS-only ship moves it too), `GET /webview-hashes` serves the
  live hashes (a manifest `bundle.mts` emits into the packaged app
  through the kit's `stampPackagedPages`, read back by its
  `getWebviewHashes` — both `@olivierzal/homey-kit/node`; `api.mts`
  passes the manifest URL, a REQUIRED argument: a default once
  resolved against the kit's own module in `node_modules`), and a
  mismatch triggers ONE refetch of the document through a never-cached
  address (`?fresh=<identity>` — a bare reload can be re-served the
  same stale document from the HTTP cache; sessionStorage guard,
  `watchSettingsFreshness` from `@olivierzal/homey-kit/settings`, the
  settings page's fixed-route wiring of the `/webview` primitive
  `watchWebviewFreshness`), whose fresh stamps pull the fresh assets;
  a mismatch that survives its refetch is reported to
  `POST /boot-error`. The guarantee lives in the BOOT check, and which
  surface needs it was measured on device (2026-08-07): the web-app
  settings page is destroyed and REMOUNTED when the app restarts, and
  mobile widgets reload too — both are fresh for free. Only the mobile
  settings page survives an app restart, so it alone never boots again;
  that is why the watcher re-checks on RETURN TO THE FOREGROUND
  (`visibilitychange`), the trigger that covers it. The
  `webview_hashes_changed` realtime event the app used to emit at its
  own boot guaranteed NOTHING on its own: it fired at the end of
  `onInit`, i.e. exactly when the restart had just disconnected every
  open page, so its audience was absent by construction (measured: an
  open mobile page produced no request and no breadcrumb). Kit 6.0.0
  dropped the channel and this app stopped emitting it; never re-add a
  poke as a substitute for the visibility trigger. Every failure
  path stays open: an unstamped page, an absent route or denied
  storage must never take a working webview down.
  When the bundle still fails to boot, the `onHomeyReady` poll's timeout
  beacon POSTs the `userAgent` plus a `fetch` probe of the bundle to
  `/boot-error` (`app.error`) before degrading, distinguishing a fetch
  failure from a parse-or-runtime crash (pre-es2020 engines). Webview
  runtime-API floor: es2023 array methods are accepted
  (`toSorted`/`toReversed` ship today), but nothing newer — no iterator
  helpers (`.entries().map()`, 2025-era): esbuild lowers syntax only. Settings pages and
  widgets do NOT style the same way: settings follow the Homey Style
  Library (`homey-form-*`/`homey-button-*`; in a `homey-form-group` the
  control is a SIBLING after its label — see
  custom-views/html-and-css-styling in the Homey docs), while widgets
  get injected CSS variables and their own class set. Do not copy
  markup across the two, nor from com.melcloud's settings (which nest
  controls inside labels).
- `homey-api-override.d.ts` — the declaration module `paths` maps
  `homey-api` to (`tsconfig.json`): the surface actually used, in place
  of the package's own `.d.ts`, which carries 145 errors of its own and
  a `createAppAPI({ homey: Homey })` whose `Homey` it never declares.
  A module, not an ambient `declare module`: it imports the SDK
  instance by name at the top, and the mapping keeps the package's
  file out of every program — which is what lets the family's
  declarations program (below) include `**/*.d.ts` and reach
  `homey-override.d.ts`, whose `import type` of `app.mts` drags the
  app graph and its `homey-api` imports along. Nothing checks a `.d.ts`
  under `skipLibCheck`: the bare `Homey` this file carried from
  2025-09-08 (a copy of the package's 4 256 lines) to 2026-11-04
  decayed to the error type and `createAppAPI` accepted anything in
  silence. Two guards now: `tests/types/homey-api-override.ts` pins the
  parameter — the SDK instance fits, a number is refused — and
  `typecheck` chains `tsconfig.declarations.json`, the family's
  `tsconfig/declarations` overlay (configs 8.6.0: `skipLibCheck: false`
  and `noEmit`) over this repository's own `.d.ts`, which the
  `check-declarations.sh` step of the family CI proves reaches each of
  them (one second; nothing of homey-api in that graph).
  `skipLibCheck: true` itself stays: the modern default (`tsc --init`,
  `@tsconfig/strictest`), with no per-package exemption in TypeScript
  and a homey-api `.d.ts` that does not compile. Measured and refused:
  the `.ts` spelling of a declaration file (the Homey CLI compiles from
  `tsconfig.json` and would ship six empty fossils per app) and the
  ambient `declare module` form (a script by necessity, hence an
  `import('homey').Homey` the lint forbids, and a package file the
  main program still loads under the shadow). `homey-override.d.ts` is
  the SDK's
  one augmentation seam and nothing else: the `HomeyTypes` interface
  augmented under `declare module 'homey'` with
  `app: MELCloudExtensionApp`, which types `homey.app` — how the
  `api.mts` handlers and the listeners see the app class. The settings
  manager is narrowed app-side, in `types.mts`: `ManagerSettings`
  extends the SDK's class and takes its `get`/`set`/`unset` signatures
  from the kit's `TypedManagerSettings<HomeySettings>` (`settings.get`
  is `any` on the SDK manager — the narrowing is what keeps the direct
  reads typed), gathered in `MELCloudExtensionHomey extends Homey`,
  which only the app class re-declares `homey` with. Since the SDK
  types 1.x, `homey` exports the `Homey` class by name
  (`import type { Homey } from 'homey'`), so the 0.3.x-era
  `interface Homey extends HomeyLib { … }` augmentation names the
  class as its own base and collides on every member it re-types —
  errors `skipLibCheck` hides inside a `.d.ts`, leaving a block that
  narrows nothing (measured 2026-11-04 against 1.8.3); never bring it
  back. `lib/homey.mts` re-exports the runtime `App` class only, under
  the `HomeySdk` default binding (`Homey` is one of the SDK's named
  exports, so `import-x/no-named-as-default` refuses it as the
  default's local name); the `import-x/no-extraneous-dependencies` /
  `no-named-as-default-member` carve-out for that one file is the
  preset's `homeyShimBlock` in `@olivierzal/configs`, not a local
  disable.

## Platform gotchas

- `.homeycompose/` is the SOURCE for `app.json` and `locales/*.json`;
  commit the CLI-generated outputs verbatim (no trailing newline). The
  CLI MERGES each source locale into the generated file it finds
  (`HomeyCompose._composeLocales`, read in homey 4.6.3 on 2026-11-22):
  a text written in a generated locale alone survives every build and
  is lost the day the file is generated afresh, and nothing ever
  removes a key the source dropped. `log.revertFailed` lived that way,
  in the thirteen generated locales and in no source, from 2026-09-11
  to 2026-11-22. `tests/unit/locales.test.ts` holds the generated
  locales to their sources (the kit's `findLocaleDrift` since homey-kit
  9.2.0: texts, wordings, and a language that has only one of the two
  files), every message the app pushes to the English source, and every
  language to English's texts.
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
- Home ATA devices (`home-melcloud`) do NOT expose
  `measure_temperature.outdoor`; only Classic ATA devices do. The
  default outdoor-source selection and the sensor list must never
  assume it.
- Both ATA drivers share `thermostat_mode` values (incl. `cool`) and
  the 10–31 °C `target_temperature` range; the setpoint ceiling is read
  from `capabilitiesObj` at runtime (31 °C fallback). The floor is a
  constant, `MIN_COOLING_TEMPERATURE` (16 °C): that range is the
  manifest's, one for every mode, where MELCloud holds a unit within the
  range it advertises per mode, 16 to 31 °C in cooling on the units read
  here. A target computed under it came back on the tile as 16 °C a
  second after the write, was taken for a change made by hand, and cost
  the user their own temperature: 16 °C was what the unit got back when
  it stopped cooling (until 2026-12-23, seen in the suite, not reported).
  Two limits stay. (1) Some units advertise 19 to 30 °C (public
  listings, read the same day): for them the loss remains under 19 °C,
  and above 38 °C outside a target over 30 °C is answered by 30, taken
  for a change by hand and asked again without end. The cure is the
  unit's own range, which com.melcloud reads and would have to serve
  here; it is not built, and no other constant replaces it. (2) An own
  temperature under 16 °C is given back to a unit that still cools when
  the adjustment restarts or is switched off then: the unit keeps 16 °C,
  and the debt is closed.
- The comfort setpoint and the debt are ONE record, not two. It is the
  `previous` member of the `adjustments` entry (below): what the device
  held when the app engaged is both the floor the calculation uses and
  the value owed back, so a separate `thresholds` map was a second store
  for the same number, kept in step by hand — exactly the kind of pair
  that drifts when one side's sanitizer drops an entry. The key is gone;
  installs carrying it just stop reading it. A missing entry means
  ABSENT, never a stand-in value: nothing is written and
  `log.noThreshold` is reported (it used to send 0 °C — the placeholder
  reaching the unit as a real command). A missing outdoor reading is
  treated the same way: no efficiency floor rather than one computed
  from 0, and `#getTargetTemperature` returns `null` when neither floor
  is known. A setpoint the app cannot READ is refused the same way: the
  device is left unadjusted rather than written into a debt that could
  never be repaid (`Number()` used to turn that absence into 0, or into
  a NaN that JSON stored as `null` and the sanitizer then dropped).
- Restoring a setpoint is EVENT-INDEPENDENT, and that is the whole
  design. The `adjustments` setting is a ledger of what this app owes
  each device — `{ previous, written }`, what it found and what it put
  there — written on every successful write and cleared only once the
  device has taken its value back. It has exactly two writers, named for
  their intent: `recordComfort` (the value found, then any the user
  chooses) and `recordWrite` (what actually reached the device); each
  keeps the other member. The capability listeners remain the
  fast path (leaving cooling settles immediately), but correctness lives
  in `#reconcileAdjustments`, which runs on every restart (boot, device
  add/remove, settings apply) and re-judges every outstanding debt
  against the LIVE `thermostat_mode`. That is what survives the four
  ways a listener never sees a device leave cooling: a realtime
  reconnect (homey-api wires no `onReconnect`, so missed events are
  never replayed), a crash or reboot with no `unload`, the extension
  being disabled, and a device opted out of adjustment — a device
  `DISABLED_SOURCE` excludes from `autoAdjustCooling` must still get
  back what was taken from it. Two refusals are deliberate: a setpoint
  that no longer holds `written` carries a decision made after ours and
  stands (`log.kept`), and an unreadable one settles nothing, leaving
  the debt for a later pass rather than commanding blind. Never make
  the restore depend on the threshold map, on a live listener, or on
  having witnessed the transition.
- Restarts are SERIALIZED (`#queueRestart`): `autoAdjustCooling` is a
  critical section — tear down, settle, rebuild — and two overlapping
  runs (a device event landing on a settings apply) raced for the same
  device slots, leaving a listener installed by the losing run alive but
  unreachable, still writing setpoints nothing could settle. The
  listener registry is keyed by device id for the same reason: an array
  cleared by length reset cannot express ownership.
- Independent per-device work goes through the kit's `settleAll`
  (`@olivierzal/homey-kit` root, on the same `Logger` seam as
  `fireAndForget`), not `Promise.all`: the aggregate must attempt
  every branch and report each failure on its own. `Promise.all` would
  abandon the restart at the first rejection — skipping the very
  reconciliation meant to repair it — and would surface one reason while
  hiding the others. Keep `Promise.all` only where the caller genuinely
  cannot continue without every branch. The helper was born here as
  `lib/settle-all.mts` and hoisted at the 5.2.0 adoption, once
  com.melcloud carried a byte-identical copy.
- Outdoor sources are per device (`outdoorSources` setting: null/absent
  = Homey weather, `'none'` = the device is not adjusted at all); the
  legacy global `capabilityPath` is migrated to every known AC device
  once, then unset.
- Both per-device maps are reached ONLY through the app's accessor pairs
  (`outdoorSources`, `adjustments`): the key name and its sanitizer live
  together, the getter hands back a sanitized fresh copy, and no caller
  can write past the contract its reader assumes.
- Entries for devices Homey no longer knows are deliberately NOT pruned.
  They are inert — `#inheritedSource` matches on the live grouping, and
  Homey ids are UUIDs, so a stale entry can neither be resurrected nor
  influence an inheritance. Pruning was designed and refused: the only
  place to run it is after `#loadDevices`, which empties the device list
  before its network call, so any hiccup (com.melcloud stopped, a failed
  read) would wipe every source and adjustment record the user configured — and
  a wrongly-pruned source does not self-heal, the device re-seeds as a
  newcomer straight to `DISABLED_SOURCE`. Map hygiene does not justify a
  destructive operation on user configuration.
- Grouping joins on the MELCLOUD id (`device.data.id`), never the Homey
  id: `/devices/groups` speaks MELCloud ids while every settings map is
  keyed by Homey id. `lib/group-devices.mts` exports `toJoinKey` as the
  single home for that conversion — confusing the two spaces silently
  broke building inheritance for every newcomer, and test fixtures must
  give devices a `melcloudId` distinct from their `id` or they cannot
  catch it.
- The Homey weather (home-screen temperature) is served by the LOCAL
  weather manager. Route it through the connected homey-api session's
  generic `call({method, path: '/api/manager/weather/weather'})`: the
  app-side `homey.api.get` rejects with `Missing Session`. The generic
  call dates from a homey-api that listed no weather manager; its
  specification lists one since (`ManagerWeather.getWeather`, read in
  3.21.3), over the same endpoint, and the call was left as it is. Read
  `temperatureCelsius`, not `temperature` (unit-dependent); poll it (no
  push events), readings are sanitized by `lib/to-temperature.mts`
  (anything non-finite reads as null, never 0/NaN).
- The Web API session (`createAppAPI`) is held to the manifest's
  `apiScopes` on Homey v13.7.1 and later; older versions ignore the key
  and grant everything. Three scopes, each for calls the session makes:
  `homey.device.readonly` (listing the devices, reading and watching
  their capabilities), `homey.device.control` (writing a target
  temperature) and `homey.geolocation.readonly`, the one to remember:
  the Homey weather names no manager in the code, and Homey files its
  endpoint under the location's scope (homey-api's specification says
  so). Measured on a Homey at 13.7.1-rc.3 (2026-12-23), a temporary GET
  route making that one call: with the two device scopes alone the
  weather answers `Missing Scopes` while the devices are read as
  before, and with the third it answers. Without it the DEFAULT source
  would read as "no measurement" on every such Homey, and nothing would
  say why. The control scope was read in the specification
  (`setCapabilityValue`), not measured: that takes a write to a real
  unit. A scope cannot be added for free: an update that asks for one
  more is installed on no Homey until its owner accepts it by hand. So
  a new call made with that session is checked against the `scopes` of
  its operation in homey-api's specification BEFORE it is written, and
  `tests/unit/api-scopes.test.ts` pins the list. The scopes do not
  limit the SDK: the call to com.melcloud goes through
  `homey:app:com.mecloud`. Apart from the scopes, the owner of a Homey
  at v13.7.1 or later may limit the session to selected devices,
  whatever the manifest says: `getDevices` then lists those alone, a
  call about another answers `403 Device Not Allowed`, and Homey
  restarts the app at each change. The app reads its devices at every
  start, a failed read is "unknown" and a source it cannot reach "not
  found", so it follows a selection with no change to its code: a heat
  pump left out is not adjusted, a source left out is not read. One
  cost is the platform's, and no code here can lift it: a heat pump
  taken out WHILE it carries an adjustment can no longer be written to,
  so it keeps the target the extension gave it. Its entry stays on
  record (`#reconcileAdjustments` leaves the entry of a device Homey no
  longer lists in place) and is judged again at the first pass that
  lists the device, which is when its own temperature can go back. The
  README therefore asks for the adjustment to be switched off first, as
  before an uninstall.

## Naming & authored-content conventions

- What `@typescript-eslint/naming-convention` cannot see is convention
  too: booleans read as questions even untyped (`isX`/`hasX`), handlers
  as verbs; a name states what the thing IS, never its history. Test
  files are named after the unit under test (`<module>.test.ts`); shared
  test helpers keep their family's names — apps say `assertDefined` and
  `mock(overrides)` where the libraries say `defined` and
  `mock(value?)`: two test families, deliberately not unified.
- Static markup and styles live in `.html`/`.css` files. TS builds DOM
  only when the content is programmatic (computed values, per-item
  nodes), via `createElement` — never `innerHTML` (`no-unsafe-dom-html`
  enforces it). Inline style writes are reserved for values CSS cannot
  express; anything static belongs in the stylesheet, following the
  CSS/HTML lint rules' spirit even where no rule captures it.
- The webview runtime floor (es2023: no `Object.groupBy`/`Map.groupBy`,
  no iterator helpers, no `v` regex flag) is DERIVED, not precautionary:
  the Homey mobile app requires iOS 16.4 or later (App Store, read
  2026-08-11) and a Homey app only ever gets the system WebKit, so the
  worst legitimate engine is iOS 16.4's — es2023-complete, short of
  every es2024 gain (`Object.groupBy` and `Promise.withResolvers` need
  Safari 17.4, the `v` flag 17). es2024 becomes derivable when that App
  Store minimum reaches 17.4; Android never binds the floor, its System
  WebView being evergreen.
- The floor is enforced by a scoped lint block over `settings/` — the
  tsconfig cannot express two runtimes in one project. A
  `tsconfig.webview.json` floor was probed and refused on com.melcloud
  (2026-08-06): tsc checks the import CLOSURE, which crosses into
  node-side code — the same shape exists here (`settings/` imports
  shared `lib/` and `types/` modules).
- The stylesheet has the SAME floor, held by the preset's CSS gate:
  since configs 5.0.0 `css/use-baseline` is bound to Baseline 2022 (the
  last year whose every entry sits inside the iOS 16.4 WebKit — 2023
  would admit what Safari 16.5 brought) plus an exact-name allowlist
  (`color-mix()`, `mask-image`, `outline`: Baseline dates a feature by
  the LAST core browser to ship it, so the year alone rejects CSS
  WebKit had before the floor). Classified at the 5.0.0 adoption
  (2026-09-07): `settings/styles.css` passes with zero findings and
  leans on nothing in the allowlist, and the option triple is the only
  `eslint --print-config` difference the release makes here. A
  rejection is triaged against MDN's browser-compat data, never waved
  through: a feature Safari 16.4 or lower carries re-enters the
  allowlist IN CONFIGS with its Safari release (a family release,
  adopted by a pin bump); anything newer is rewritten here. Never
  re-declare the rule locally — its options array replaces rather than
  merges, so a partial override silently drops the allowlist.
- TWO floors coexist, on UNRELATED engines — never let one move the
  other. On the **webview** side the danger is APIs, because esbuild
  lowers syntax but NEVER polyfills (`Object.groupBy`, iterator
  helpers…); the `v` flag joins them because esbuild defers it instead
  of lowering it — under the bundler's es2020 target the literal ships
  as a `new RegExp` call, so an escapee fails at RUNTIME, inside the
  feature that runs it, not at parse. Narrower blast radius, same ban.
  The **node-side** floor is the Homey's own Node, and it is held by
  the manifest's `compatibility` declaration, not by a check.
- A floor is declared from WHERE THE CODE RUNS, never from what a
  dependency happens to require, and this app runs on every Homey Pro,
  the 2016-2019 models included. `compatibility: ">=12.9.0"` is
  Athom's own documented Node 22 boundary ("as of Homey v12.9.0, all
  Homey platforms run apps on Node.js v22"), and it already covers the
  `engines` of every shipped dependency. Raising it cannot ask for a
  newer Node: the manifest names a version of Homey, never a model nor
  a version of Node, and the two firmware lines (the 2016-2019 models,
  the later ones) are numbered independently over the same range, both
  on a stable 13.x (13.5.0 on the older line, September 2026). So the
  floor is the LOWEST Node among the models served. A newer one on the
  later models would not move it: code written for that Node would
  install on the older ones too, and fail there. What lifts it is the
  owner's decision to stop serving them, never a firmware.
- The package's own `engines` answers a DIFFERENT question — what the
  toolchain needs in order to install and run this tree — and is
  derived from the installed dependency tree exactly as configs derives
  its own, never copied from a sibling or nudged by hand (measured
  2026-09-28 over the TOOLCHAIN — the devDependencies and their trees:
  `@olivierzal/configs` 7.0.0 and its `eslint-plugin-es-x` 10.0.1
  require `^22.23.0 || ^24.18.0 || >=26.4.0`;
  `eslint-plugin-package-json`, `eslint-plugin-jsdoc` and jsdoc's two
  parsers `^22.22.2 || >=24.15.0`; vitest 5
  `^22.12.0 || ^24.0.0 || >=26.0.0`; their intersection,
  `^22.23.0 || ^24.18.0 || >=26.4.0`, is the value `engines` carries,
  with `.nvmrc` on its lower bound; re-derive it when that tree
  moves). A SHIPPED dependency's engine never enters the derivation:
  it speaks about the device runtime, where this app runs on the
  Node 22 firmware regardless, and folding a higher one in would raise
  the toolchain floor to a Node no Homey ships — `homey-api` once
  declared `>=24` and was left out for exactly that reason; at 3.20.0
  it declares `>=22` (read 2026-09-28), inside the range, so today
  nothing stands above the floor. `npm ci` only warns on an engine
  mismatch (no `engine-strict`) and nothing else.
  It states nothing about the device, and CI's `22.20` coverage leg
  legitimately runs BELOW it: that leg is the on-device fleet floor
  (a Pro 2019, measured 2026-08), and the reusable CI sets no
  `engine-strict`, so `npm ci` warns there rather than fails. Neither
  floor ever moves the other.
- Node-side runtime APIs above es2022 are therefore LEGITIMATE:
  `toSorted`/`toReversed` (Node 20), `Object.groupBy` (Node 21) and
  `Promise.withResolvers` (Node 22) all predate the declared engine,
  and `@olivierzal/homey-kit` already calls `toSorted` inside the boot
  path. Never rewrite one away for an engine the manifest does not
  claim — `pushToUI`'s `toReversed` and `group-devices.mts`'s
  `toSorted` stay exactly as they are. The same holds for syntax:
  `files.mts` reads its JSON through import attributes, the statically
  analysable form, and node-side regexes take the family's `v` flag —
  only the webview globs step down to `u`, and that step-down is the
  scoped block's job, never a second overlay.

## Tooling boundary (@olivierzal/configs)

The shared tooling lives in `@olivierzal/configs` (exact pin): the
eslint `homeyApp` preset (plugins are the package's dependencies — no
plugin devDeps here; the webview floor rides its `webviewFloorFiles`
glob), the prettier config (`"prettier"` key in package.json, no local
file), the `tsconfig/app` base (`outDir` stays local — paths in an
extended tsconfig resolve against the base file inside node_modules)
and the vitest coverage bar (`coverageDefaults` from
`@olivierzal/configs/vitest-coverage`: the `text` + `lcov` reporters
and the four 100 % thresholds, spread into `test.coverage`; the
`include`/`exclude` globs stay local — which files count is per-repo
identity, how high the bar sits is not).
The overlay keeps ONLY per-repo verdicts: the lint ignores and the
`**/*.d.ts` block around `homey-api-override.d.ts`. Naming comes whole
from the family core, strict by default — properties are camelCase and
the only departures are the preset's scoped escapes (capability-shaped
keys for the platform, quoted keys, the `__` sentinel). Re-tightening it
locally is not worth what it costs: the rule's options array replaces
rather than merges, so a partial override silently drops every entry it
omits, and a full copy drifts from the core it duplicates. Do not
re-declare family policy locally — a rule evaluation or version bump
happens in configs, adoption is a reviewed pin bump. The
ci/claude/dependabot/dependency-review/pr-title/zizmor workflows are
stubs calling the family reusables in OlivierZal/configs, pinned
`@<sha> # vX.Y.Z`. Dependency
vulnerabilities are GitHub's own — Dependabot alerts scan continuously
and carry the named, reasoned dismissals (an exception lives on the
advisory, so it cannot outlive it, and this repo's `parseuri` ReDoS is
dismissed there), while `dependency-review` judges what a PR
introduces. `validate.yml` and `publish.yml` are stubs since configs
6.0.0 / homey-kit 6.1.0, over the kit's `reusable-homey-validate.yml`
and `reusable-homey-publish.yml`: the Homey App Store path is Homey
process, so it lives with the kit — a TWO-CHANNEL package from 6.1.0,
pinned by SHA with the release tag as the version comment, the same tag
as the npm pin (configs' `check-pins.sh` polices the pair for the kit
as it does for configs, so a kit adoption moves the `uses:` refs in the
same commit as the pin). The caller keeps its triggers, its grants,
its `HOMEY_PAT` secret and its bundle list (`settings/index.js` and
`.mjs`, the compat pair); the required check reads
`validate / Validate app`. A second job of `publish.yml`, over the
kit's `reusable-homey-build-link.yml` (9.1.0, with the `actions: read`
grant it takes), reads the page of the uploaded build off the publish
job's log and prints it in the run's summary: a release is published
from that page, where the publish job answers the app's. The
composite action is gone since the configs 6.1.0 / homey-kit 6.2.0
adoption — each reusable reaches its
OWN repository's `.github/actions/setup-node-and-install` through
`$/`, GitHub's self-repository syntax (the repository that defines the
workflow, at the running commit; GitHub.com only, runner 2.336.0 or
newer); what used to be this app's own settings on it
(`node-version: '22'`, the `@olivierzal` `registry-url`/`scope` that
makes setup-node write the `.npmrc` the publish action needs,
`require-npm-token: 'true'` with `npm-token` — GitHub Packages needs
auth even for reads) now lives in the reusables.
`claude-dependabot-fix.yml` went with configs 6.0.0: the fix workflow
was retired (zero successes in 4,296 runs, and a success path the Sonar
gate refuses by design), and the `.github/zizmor.yml` ignore that
existed only for it went too. `.github/zizmor.yml` is back since
zizmor 1.31 (2026-10) for one line-scoped entry: the `claude.yml` stub's
`issue_comment`, owner-gated by the family workflow it calls (the
verdict is in configs' `.github/zizmor.yml` and `CLAUDE.md`).

The bare `homey-apps-sdk-v3-types` devDependency beside the
`@types/homey` alias is NOT a duplicate, and the two lines must move
together when the SDK types bump (`^0.3.12` → `^1.8.3` on 2026-11-04,
with the kit 9.0.0 adoption; Dependabot's `minor-and-patch` group does
not cover the alias — its #1378 moved the bare name alone, which
changes nothing for TypeScript since `homey` resolves through the
alias — the pair is a hand-kept invariant). The alias is what lets `homey` and
`homey/lib/…` resolve for TypeScript; the bare name is what satisfies
`import-x/no-extraneous-dependencies`, which checks the RESOLVED
package's real `name` against the manifest and never maps `homey` back
to `@types/homey`. The app preset runs the rule without `includeTypes`,
so the type-only imports pass on their own; the value imports need
the bare name declared: `tests/unit/homey.test.ts` mocking
`import('homey')` (measured 2026-09-07: removing the line fails lint on
exactly that file and nothing else — typecheck, tests and build all
still pass, which is why it reads as dead to a grep), while
`lib/homey.mts` is a value import too and passes only because the
preset's `homeyShimBlock` exempts that one file — drop the exemption
and the count becomes two. Never "deduplicate" it.

## Runtime boundary (@olivierzal/homey-kit)

`@olivierzal/homey-kit` (exact pin, a PRODUCTION dependency — the
manifest reader runs on the device) owns what used to be copied across
the three apps: the dirty gate and the freshness primitive
(`/webview`); the settings transport and `watchSettingsFreshness`, the
settings page's whole handshake — the `settings` entry,
`GET /webview-hashes`, the `POST /boot-error` breadcrumb with a
swallowed outcome — which
`start` awaits first and skips its own init on `true` (`/settings`);
the package-time stamp producer `stampPackagedPages` (+ `stampHtml`,
`stampReferences`) and the manifest reader (`/node`);
`fireAndForget`/`settleAll`/`getErrorMessage`/`sequential` (+ the
`Logger` seam), the changelog announcement `announceChangelog` (over
`selectChangelogEntries`; `NOTIFICATION_DELAY_MS` is exported so the
suite advances its fake timers by the kit's figure, never a restated
one) and the settings-page breadcrumb `logSettingsRoute` (+ the
`BreadcrumbLogger` seam; labels are `METHOD /path`, one spelling for
the three apps) (root); the typed-manager generics (`/types`:
`TypedManagerSettings`, whose member signatures `types.mts`'s
`ManagerSettings` takes — `TypedManagerDrivers` has no consumer here,
this app ships no drivers); the typed element accessors (`/dom`); and,
under `/testing`, the
analysis kernels — the API contract and the route guards — plus the
plain test helpers `assertDefined`, `mock`, `settleDetached`,
`getMockCallArg` and the `InteropModule` shape. A change to any of them
is a kit release adopted here by a pin bump — never a local edit, and
never a re-derivation. The webview-floor closure is NOT one of them any
more: since 2026-09-14 `tests/unit/webview-floor.test.ts` asks esbuild
for the metafile of the real entry points and checks every input of
this app against `webviewFloorFiles`, both read from
`scripts/webview-perimeter.mts` — the one declaration the bundler and
the lint share. That is the bundler's own answer to what the bundle
emits, neither a text scrape of two config files nor a re-derivation
of the kit's `analyzeWebviewFloor` walk, which this app no longer
imports. What the bundle takes from the family's libraries is floored
by each library's own lint, through a list no test here can read
(`WEBVIEW_FLOOR_FILES` in the library's `eslint.config.ts`). So the
same suite NAMES the library modules the bundle emits, as a set
(2026-12-23: seven of the kit, each read against the kit's list that
day): one that joins it, or leaves it, fails there, and whoever updates
the names reads the newcomer against that list. Outside it a module is
linted for the Homey's Node alone, where a fixer is free to write an
API the page's engine lacks. The three former copies (the inlined stamp producer in
`scripts/bundle.mts`, the freshness triplet in `settings/index.mts`,
the closure walk in `tests/unit/webview-floor.test.ts`) and the shared
helpers in `tests/helpers.ts` were deleted at the 5.1.0 adoption; the
5.2.0 adoption deleted three more — `lib/settle-all.mts`, the inlined
changelog delivery in `app.mts` `#createNotification` (now one
`announceChangelog` call, the Homey instance passed as the scheduler so
the timer stays `this`-bound and disposed at uninit) and the local
`logSettingsRoute` in `api.mts`. The kit's `createSettingManager` and
`watchWidgetFreshness` (`/widget`) have no consumer here — this app
persists no API-library session and ships no widget — and neither does
`sequential` any more: its one caller was the changelog delivery, which
now runs inside `announceChangelog`. `/manifest` has none either: 9.0.0
types its inputs with the SDK's own `DriverManifest` shapes, and this
app ships no drivers — its one manifest read is
`homey.manifest.version`, the SDK's `AppManifest`.

What stays local, by measurement rather than omission:

- `tests/helpers.ts` keeps only `cast`, the off-shape feeder the
  sanitizer tests need — melcloud-api's helper, not a Homey one.
- `lib/errors.mts` (`NotFoundError`): unlike the two sibling apps, this
  one forces `super('notFound')` and `api.mts` throws it with NO
  argument, because `settings/index.mts` matches on that exact message
  (`message === 'notFound'`) to tell "no MELCloud device paired yet"
  from a real failure. Swapping in the kit's class — whose message is
  whatever the caller passes — would silently break that branch, and no
  test would see it. Extend the kit class or keep this one; never
  replace it blind.
- `homey-api-override.d.ts`, and the `lib/` helpers no sibling shares.

`api.mts` passes the manifest URL to `getWebviewHashes`, a REQUIRED
argument: only the caller knows where the bundler stamped it, and the
inferred default the kit once had resolved `../webview-hashes.json`
against its own module in `node_modules`, failed open with an empty
map and silently disabled the freshness handshake. The URL stays bound
app-side, from the app root.

## Lint doctrine

- Code adapts to the rules, never the reverse. Never add a disable —
  not inline, not through config options or ignore regexes: refactor
  until the rule passes. One counterweight: when every compliant shape
  reads worse than the violation (a rule-pair conflict, a
  protocol-imposed form), the documented disable IS the honest form.
  Current irreducible: the TS9019 isolatedDeclarations carve-out in
  `lib/homey.mts` (the fire-and-forget disable moved to the kit with
  the primitive).
- Naming is stricter than com.melcloud: properties are camelCase-only
  in app code. The tests block relaxes it (documented in the config)
  because test doubles mirror external contracts: capability ids
  (snake_case, dotted), device ids (hyphenated), module export names
  (PascalCase) and Homey's `__` translation method.
- Ambient `*.d.ts` files have a scoped carve-out (script parse,
  namespace-merged classes) — also documented in the config.
- A config-level `'off'` with a one-line reason is not a disable: it
  is the triage ledger for opt-in rules that were evaluated and
  refused (tool-ownership overlap, platform floor, absent domain).
  Disables suppress an adopted rule; ledger entries record a verdict —
  re-evaluate one when its stated reason expires (target bump, new
  tooling).
- Zero-warning policy: every enabled rule is at `error`.
- Test doubles are SYNC where the real API is async (the caller's
  `await` handles both): `mockImplementation(async …)` without an await
  trips `require-await`, and non-async promise-returning arrows trip
  `promise-function-async` — type the `vi.fn` as value-returning
  instead.
- `useDefineForClassFields` wipes fields assigned by `super()`: a
  subclass re-declaring an Error option (like `cause`) must use
  `declare`, not a field initializer.
- All-type exports hoist the keyword (`export type { A, B }`); mixed
  exports keep inline `type` specifiers, mirroring the
  inline-type-imports style. No shipped rule enforces the export side
  (`consistent-type-exports` tolerates inline specifiers once present;
  `import-x/consistent-type-specifier-style` covers imports only): the
  convention is maintained by hand, in review — a bespoke
  `no-restricted-syntax` selector for it was removed by decision
  (2026-07-28).

## Repo process

- Companion docs are part of a change's definition of done: whenever a
  PR changes behavior, API surface, requirements or process, the same
  PR updates the affected companion files (README.md, CONTRIBUTING.md,
  SECURITY.md, CLAUDE.md) — never a later sweep; the 2026-08 README
  audit caught exactly the drift this prevents (a shipped Home ATW
  driver absent from its README, a stale `Result` kind list).
- README.md speaks to the app's USER, a Homey owner: what the app does,
  in the words Homey shows, how to get started, and what the UI does
  not say by itself. No technical detail there (build, compiler, tests,
  modules, protocols): that is CONTRIBUTING.md's and this file's
  (owner's rule, 2026-11-22).
- Every substantive wave ends with a cleanup pass over its own diff —
  residue (history comments, orphaned helpers, stale doc claims),
  simplification, and the factoring the change just made possible.
  Features land first, the sweep runs second, so the sweep covers
  them; a wave is not done until that pass has run.

- Design phases (on Olivier's call, start and end): iterate on
  `design/*` branches with dev-installs only — no PR merges, no tags,
  no releases, no App Store publishes until he lifts the pause.
- `main` is protected (PRs only, squash merges); CI must be green.
- The PR title IS the commit that lands: `squash_merge_commit_title` is
  `PR_TITLE`, so the title is the single source (under the former
  `COMMIT_OR_PR_TITLE`, a one-commit PR silently took its commit subject
  instead). It must follow Conventional Commits, which the required
  `PR title` check enforces (`.github/workflows/pr-title.yml`,
  byte-identical in the SEVEN repos that call the family reusables —
  every repo but `configs`, which hosts them and whose own copy
  differs; md5-verified 2026-08-30, the count having gone stale at five
  when `api-core` joined) — default type set, no scope
  allowlist, and no `subjectPattern`: subjects legitimately open on a
  proper noun. Dependabot's prefixes are pinned to `build(deps)` /
  `build(deps-dev)` rather than inferred, which is what had it land a
  different style in each repo.
  The **subject** casing stays inferred and cannot be pinned:
  `commit-message` accepts only `prefix`, `prefix-development` and
  `include`, so Dependabot keeps matching each repo's own history
  (`Bump undici` in one, `bump temporal-polyfill` in another). Left
  alone by decision (2026-08): a Dependabot commit subject is not a
  contract, the PR title is — and the `PR title` check already holds
  that one.
- After every push, monitor the triggered pipelines to completion — the
  PR checks after a push, the publish run after a release tag — and act
  on the outcome: rerun transient infra failures (a SonarCloud 504 is
  not a finding), fix real ones. Work is not done while its pipeline is
  red or unwatched.
- Copilot reviews every PR, and every review thread (Copilot or human)
  must end RESOLVED: with a code change when the point holds, or with a
  reasoned reply when it does not — verify claims against sources
  before acting either way. Resolve the thread once settled; none left
  dangling.
- Auto-merge is never armed on an authored PR (verdict 2026-09-07:
  api-core#12 had it armed and merged 13 s before Copilot's review
  landed, leaving two threads on a merged PR, one of them real). A PR is
  merged by hand, on its FINAL head, once three things hold at once:
  every check is SUCCESS or SKIPPED, the Sonar PR window is at zero open
  issues with the gate OK, and every review thread is settled. The
  Dependabot lane (`.github/workflows/dependabot.yml` arming
  `gh pr merge --auto` once CI passes) is the one deliberate exception
  and stays as documented.
- SonarCloud must be spotless for a PR to merge — and the quality gate
  passing is necessary, NOT sufficient: the free-tier gate tolerates
  3 % duplication on new code, lets code smells through, and cannot be
  customized, so the real bar is ours, held in review. That bar is
  zero on BOTH windows — new code and overall alike: zero open issues
  of every kind (bugs, code smells, vulnerabilities) across the whole
  project, 0 % duplicated lines across the whole codebase, and 100 %
  coverage (within the exclusions `sonar-project.properties`
  declares). A Sonar finding is handled like a lint error — the code
  adapts, or the divergence is settled as a documented verdict — never
  merged over.
- Homey App Store releases: write the user-facing changelog entry into
  `.homeychangelog.json` under the NEW version key (all 13 locales —
  the com.melcloud set), bump `version` in `.homeycompose/app.json`,
  align `package.json` via `npm version X.Y.Z --no-git-tag-version`,
  run `homey:validate` to regenerate `app.json`, and land it all
  through a PR. Then tag `vX.Y.Z` and publish a GitHub release:
  `publish.yml` fires on release-published (environment `homey`,
  `HOMEY_PAT`) and pushes to the App Store; its second job then
  prints, in the run's summary, the page of the build to publish from
  Developer Tools. Fallback when the secret is
  stale (`The access token provided is invalid`): `homey app publish`
  from an authenticated CLI — answer NO to the version prompt (a yes
  bumps and rewrites app.json) and let the changelog come from
  `.homeychangelog.json`.
- Store submissions: a rejected version number cannot be resubmitted —
  bump the patch version.
- Sonar: the CI upload step self-arms on the `SONAR_TOKEN` secret (a
  job-level env gate — the secrets context is not valid in step `if`).
  Adding the secret requires disabling automatic analysis on
  sonarcloud.io first (the two modes conflict).
