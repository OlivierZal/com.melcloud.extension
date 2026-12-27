# The Homey Web API: the record

The dated record behind `.claude/rules/homey-api.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## The declaration module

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

## The Homey weather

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

## The session and its scopes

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
