---
paths:
  - 'settings/**'
  - '/api.mts'
  - 'lib/{errors,to-timestamped-logs}.mts'
  - 'tests/unit/{api,api-contract,api-route-guards}.test.ts'
  - 'tests/unit/{errors,settings,to-timestamped-logs}.test.ts'
---

# The settings page and its routes

The record is `.claude/decisions/settings-page.md`.

## Routes

- Paths are kebab-case REST: `get*` for GET, `is*` for a boolean one,
  `update*` for PUT, a verb for POST. In the page, `fetch*` calls the app
  and `load*` reads the settings store.
- A change to a route extends two suites: `api-contract.test.ts` for the
  manifest and its handlers, `api-route-guards.test.ts` for the calls the
  page makes.
- `NotFoundError` keeps its message, `notFound`, by which the page tells "no
  unit added yet" from a failure. homey-kit's class of that name carries the
  message its caller gives: never put it in its place.

## The History

- `pushToUI` files `error.<id>` under `error`, and a plain id under itself.
  A plain one needs its entry in the page's `categories`, or it is drawn as
  a failure.
- A message exists in the English source, and in every language.

## The form

- `createDirtyGate` of homey-kit is behind Apply and Refresh. Never write
  its logic again at a call site. Its `serialize` is a pure snapshot of the
  form, never the body of a request, and each region it reads is listed in
  `fieldsetElements`.
- Grey a disabled button through `button:disabled`, never through a list of
  classes.
- The page follows the Homey Style Library: in a `homey-form-group`, a
  control comes after its label, not inside it. Never copy markup from
  com.melcloud's page or from a widget, which are built otherwise.
- Markup that adds `homey-form-*` elements is opened cold on a phone before
  it ships.
