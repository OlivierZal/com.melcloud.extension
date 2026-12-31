# Tooling and shared packages: the record

The dated record behind `.claude/rules/tooling.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## The Node to develop on

`.nvmrc` holds `26` since 2026-12-31, by a decision made in configs, whose
record on dependencies has the reasons and the measures. Until then it
named the install floor, 22.23.0. `engines` did not move, and
`.homeybuild` comes out the same to the byte on 22.24.0 and on 26.15.1.

The CI keeps its 22 and 22.20 legs, whose suites are now alone in testing
the app on the Homey's Node. Athom's CLI gains by the move: it asks for
Node 24 or newer, and `npx homey` settled for 4.4.0 under Node 22 where
Node 26 takes 4.10.0.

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
- `npm run homey:start` — `homey app run --remote` for on-device testing.

Check real exit codes; never pipe a check's output through `tail`/`grep`
to judge success.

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
verdict is in configs' `.github/zizmor.yml` and its workflows record).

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

## SonarCloud

- Sonar: the CI upload step self-arms on the `SONAR_TOKEN` secret (a
  job-level env gate — the secrets context is not valid in step `if`).
  Adding the secret requires disabling automatic analysis on
  sonarcloud.io first (the two modes conflict).
