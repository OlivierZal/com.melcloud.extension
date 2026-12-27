---
paths:
  - '/{api,app,types}.mts'
  - 'lib/{group-devices,to-device-groups}.mts'
  - 'tests/mocks.ts'
  - 'tests/unit/{api,app,to-device-groups}.test.ts'
---

# What the app takes from com.melcloud

The record is `.claude/decisions/inter-app.md`.

- No line of `package.json` ties the two apps. This one depends on whatever
  version of com.melcloud runs beside it, and com.melcloud never calls back:
  check every shape where it enters.
- It takes the driver ids `melcloud` and `home-melcloud`, the capabilities
  `target_temperature`, `thermostat_mode` and `measure_temperature*`,
  `device.data.id`, and `GET /devices/groups`. A change to one of them in
  com.melcloud is a change here too.
- `GET /devices/groups` degrades and never fails. An absent route, or a
  payload of another shape, reads as "no grouping", and the page shows one
  row per device.
- Two id spaces meet here: the grouping speaks MELCloud ids
  (`device.data.id`), and every stored map is keyed by Homey id. Join
  through `toJoinKey` and nothing else. In a fixture, a device's
  `melcloudId` differs from its `id`, or the suite cannot see a mix-up.
- Two buildings whose names match, once trimmed and composed (NFC), are one
  house, letter case kept: com.melcloud's own rule.
- The page shows one picker per building and sends the choice for each of
  its devices. What is stored stays per device.
- A device that appears after the first seeding takes the source of its
  building when the others there agree on one. Otherwise it starts disabled:
  nothing is adjusted without a choice.
- Only Classic units have `measure_temperature.outdoor`. No default and no
  list may assume it.
- The highest target temperature is read from the device, and is 31 °C when
  the device gives none.
