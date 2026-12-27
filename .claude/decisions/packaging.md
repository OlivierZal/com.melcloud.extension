# Packaging and the life of the settings page: the record

The dated record behind `.claude/rules/packaging.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## The build and its stamps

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

## The generated files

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

## How the page loads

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
  (see the cache-busting entry above) — with a content hash (`?v=`) through the kit's `stampPackagedPages`:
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

## The manifest URL

`api.mts` passes the manifest URL to `getWebviewHashes`, a REQUIRED
argument: only the caller knows where the bundler stamped it, and the
inferred default the kit once had resolved `../webview-hashes.json`
against its own module in `node_modules`, failed open with an empty
map and silently disabled the freshness handshake. The URL stays bound
app-side, from the app root.
