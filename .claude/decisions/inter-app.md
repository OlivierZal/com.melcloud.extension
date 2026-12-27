# What the app takes from com.melcloud: the record

The dated record behind `.claude/rules/inter-app.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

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

## The buildings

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
- Grouping joins on the MELCLOUD id (`device.data.id`), never the Homey
  id: `/devices/groups` speaks MELCloud ids while every settings map is
  keyed by Homey id. `lib/group-devices.mts` exports `toJoinKey` as the
  single home for that conversion — confusing the two spaces silently
  broke building inheritance for every newcomer, and test fixtures must
  give devices a `melcloudId` distinct from their `id` or they cannot
  catch it.

## The two accounts

- Home ATA devices (`home-melcloud`) do NOT expose
  `measure_temperature.outdoor`; only Classic ATA devices do. The
  default outdoor-source selection and the sensor list must never
  assume it.
- Both ATA drivers share `thermostat_mode` values (incl. `cool`) and
  the 10–31 °C `target_temperature` range; the setpoint ceiling is read
  from `capabilitiesObj` at runtime (31 °C fallback).
