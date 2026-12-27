---
paths:
  - '**/*.{mts,ts}'
---

# Names, lint and tests

The record is `.claude/decisions/code-style.md`.

- The code adapts to the rules. Add no disable, inline or through an
  option: refactor until the rule passes. The exception is a shape where
  every compliant form reads worse; its disable says why.
- A property of the app's code is camelCase. The suites may mirror an
  outside contract: capability ids, device ids, the names a module exports,
  Homey's `__`. Never repeat the naming rule here to change one option: its
  options replace the preset's whole.
- A boolean reads as a question (`isX`, `hasX`), a handler as a verb. A name
  says what a thing is, never what it was.
- Static markup and styles live in `.html` and `.css`. Code builds DOM only
  for what is computed, through `createElement`, never `innerHTML`.
- Hoist the keyword when every export is a type (`export type { A, B }`),
  and keep it inline in a mixed export. No rule holds this.
- A subclass that declares again a field its parent sets, such as `cause`,
  uses `declare`: an initializer would erase it.
- A test double is synchronous where the real call is asynchronous, and
  typed as returning the value: the caller's `await` takes both.
- A suite bears the name of the unit it tests. A new test is seen failing
  without the behaviour it pins.
