# Runtime floors: the record

The dated record behind `.claude/rules/runtime-floors.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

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
