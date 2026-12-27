---
paths:
  - '/app.mts'
  - 'listeners/**'
  - 'lib/{to-adjustments,to-listener-data,to-outdoor-sources,to-temperature}.mts'
  - 'tests/unit/{app,capability-source,melcloud-listener,weather-source}.test.ts'
  - 'tests/unit/{to-adjustments,to-listener-data,to-outdoor-sources}.test.ts'
---

# The adjustment, and what it owes

The record is `.claude/decisions/adjustments.md`.

## The ledger

- `adjustments` keeps two numbers per device: `previous`, what the app
  found, and `written`, what it put there. `previous` is both the floor of
  the calculation and the value owed back: never store it a second time.
- It has two writers. `recordComfort` takes the value found, then any its
  user chooses. `recordWrite` takes what reached the device, never what was
  about to.
- With no comfort value and no outdoor reading, nothing is written, and the
  History says so. A unit whose target cannot be read is not adjusted: it
  could never be given back.

## Giving back

- It depends on no event. Each restart (the app's start, a device added or
  removed, Apply) judges every debt against the live `thermostat_mode`: an
  event can be lost, the app can crash, a device can be opted out. The
  listeners are only the fast path.
- A target that no longer holds `written` was chosen after ours, and stands.
  One that cannot be read settles nothing: the debt waits for a later pass.
- A debt is cleared once the device has taken its value back, never before.
- Never prune the entries of devices Homey no longer lists. The list is
  empty for a moment at each reload, and a failed read would erase every
  choice.

## Restarts and listeners

- Restarts are queued (`#queueRestart`): tearing down, settling and
  rebuilding is one critical section. A device has one listener at a time,
  in a map keyed by its id.
- Independent work on several devices goes through `settleAll` of homey-kit,
  which tries each one and reports each failure. `Promise.all` stops at the
  first: keep it for branches that catch their own failure, or for a step
  that needs all of them.
- Homey and homey-api call a timer or a capability listener bare. Its
  asynchronous part goes through `fireAndForget`, or a failure ends the app.
- A source watches from its first `attach` to its last `detach`. Attaches
  that overlap await one start, and a failed start is not kept.

## Stored maps

- `outdoorSources` and `adjustments` are reached through the app's
  accessors, which hand back a checked copy. The migration of the older
  single source reads one raw, and says why.
- In `outdoorSources`, `null` is the Homey weather and `'none'` a device
  that is not adjusted. An absent key is a device not seeded yet: never fill
  it in while checking the map.
- Apply sends the devices the page showed, and they are merged into the
  stored map, which they never replace.
