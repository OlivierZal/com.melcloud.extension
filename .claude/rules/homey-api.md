---
paths:
  - '/app.mts'
  - 'listeners/**'
  - '/homey-api-override.d.ts'
  - '/tsconfig*.json'
  - '.homeycompose/app.json'
  - 'tests/types/**'
  - 'tests/unit/{api-scopes,capability-source,weather-source}.test.ts'
---

# Homey's Web API

The record is `.claude/decisions/homey-api.md`.

## The session

- `createAppAPI` opens a session that a Homey at v13.7.1 or later holds to
  the manifest's `apiScopes`. Before writing a new call, read the `scopes`
  of its operation in homey-api's specification.
- A scope is not added for free: an update that asks for one more waits, on
  each Homey, until its owner accepts it by hand.
  `tests/unit/api-scopes.test.ts` pins the list.
- `homey.geolocation.readonly` is there for the Homey weather. Without it
  the default source reads as "no measurement", and nothing says why.
- The owner may also limit the session to some devices. One left out is not
  listed, and a call about it is refused: the app reads that as unknown or
  not found, and goes on.
- The scopes do not bind the SDK. The call to com.melcloud goes through the
  permission `homey:app:com.mecloud`.

## The weather

- Read it with the session's `call`, on `/api/manager/weather/weather`:
  `homey.api.get` answers `Missing Session`.
- Take `temperatureCelsius`, never `temperature`, whose unit varies. It
  pushes no event, so it is polled. What is not a finite number reads as
  `null`.

## The declarations

- `homey-api-override.d.ts` stands in for the package's own declarations,
  which do not compile, and holds only what the app uses. It is a module,
  with its imports at the top, never an ambient `declare module`.
- `skipLibCheck` hides an error in a `.d.ts`. Two guards see it: the type
  test in `tests/types/`, and the second program of `npm run typecheck`
  (`tsconfig.declarations.json`). Keep the `.d.ts` name: a `.ts` file would
  ship, compiled to nothing.
