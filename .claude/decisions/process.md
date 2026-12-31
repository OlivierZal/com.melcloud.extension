# Process and releases: the record

The dated record behind the "Always" and "Process" sections of `CLAUDE.md`,
and behind the `release` skill.

## The app and its two Node floors

Homey app extending com.melcloud with automatic cooling adjustment based
on an outdoor temperature source. ESM only. Two Node floors, never
confused: `engines` (`^22.23.0 || ^24.18.0 || >=26.4.0`, `.nvmrc` on
its lower bound) is the TOOLCHAIN floor, derived from the installed
tree the way configs derives its own; the DEVICE floor is the
manifest's `compatibility` (`>=12.9.0`, Athom's Node 22 boundary — see
`runtime-floors.md`). It
talks to the MELCloud devices exclusively through the local Homey API
(`homey-api`) — device behavior is fixed in com.melcloud (sibling repo
with its own CLAUDE.md), never worked around here.

`.nvmrc` stopped naming a floor on 2026-12-31: it is the Node to develop
on, 26, decided in configs, whose record on dependencies has the reasons
and the measures. The app emits the same `.homeybuild` to the byte on
22.24.0 and on 26.15.1, and the CI keeps its 22 and 22.20 legs, whose
suites are now alone in testing it on the Homey's Node. Athom's CLI gains
by it: it asks for Node 24 or newer, and `npx homey` settled for 4.4.0 under
Node 22 where Node 26 takes 4.10.0.

## Repo process

- Companion docs are part of a change's definition of done: whenever a
  PR changes behavior, API surface, requirements or process, the same
  PR updates the affected companion files (README.md, CONTRIBUTING.md,
  SECURITY.md, CLAUDE.md) — never a later sweep; the 2026-08 README
  audit caught exactly the drift this prevents (a shipped Home ATW
  driver absent from its README, a stale `Result` kind list).
- README.md speaks to the app's USER, a Homey owner: what the app does,
  in the words Homey shows, how to get started, and what the UI does
  not say by itself. No technical detail there (build, compiler, tests,
  modules, protocols): that is CONTRIBUTING.md's and `CLAUDE.md`'s
  (owner's rule, 2026-11-22).
- Every substantive wave ends with a cleanup pass over its own diff —
  residue (history comments, orphaned helpers, stale doc claims),
  simplification, and the factoring the change just made possible.
  Features land first, the sweep runs second, so the sweep covers
  them; a wave is not done until that pass has run.

- Design phases (on Olivier's call, start and end): iterate on
  `design/*` branches with dev-installs only — no PR merges, no tags,
  no releases, no App Store publishes until he lifts the pause.
- `main` is protected (PRs only, squash merges); CI must be green.
- The PR title IS the commit that lands: `squash_merge_commit_title` is
  `PR_TITLE`, so the title is the single source (under the former
  `COMMIT_OR_PR_TITLE`, a one-commit PR silently took its commit subject
  instead). It must follow Conventional Commits, which the required
  `PR title` check enforces (`.github/workflows/pr-title.yml`,
  byte-identical in the SEVEN repos that call the family reusables —
  every repo but `configs`, which hosts them and whose own copy
  differs; md5-verified 2026-08-30, the count having gone stale at five
  when `api-core` joined) — default type set, no scope
  allowlist, and no `subjectPattern`: subjects legitimately open on a
  proper noun. Dependabot's prefixes are pinned to `build(deps)` /
  `build(deps-dev)` rather than inferred, which is what had it land a
  different style in each repo.
  The **subject** casing stays inferred and cannot be pinned:
  `commit-message` accepts only `prefix`, `prefix-development` and
  `include`, so Dependabot keeps matching each repo's own history
  (`Bump undici` in one, `bump temporal-polyfill` in another). Left
  alone by decision (2026-08): a Dependabot commit subject is not a
  contract, the PR title is — and the `PR title` check already holds
  that one.
- After every push, monitor the triggered pipelines to completion — the
  PR checks after a push, the publish run after a release tag — and act
  on the outcome: rerun transient infra failures (a SonarCloud 504 is
  not a finding), fix real ones. Work is not done while its pipeline is
  red or unwatched.
- Copilot reviews every PR, and every review thread (Copilot or human)
  must end RESOLVED: with a code change when the point holds, or with a
  reasoned reply when it does not — verify claims against sources
  before acting either way. Resolve the thread once settled; none left
  dangling.
- Auto-merge is never armed on an authored PR (verdict 2026-09-07:
  api-core#12 had it armed and merged 13 s before Copilot's review
  landed, leaving two threads on a merged PR, one of them real). A PR is
  merged by hand, on its FINAL head, once three things hold at once:
  every check is SUCCESS or SKIPPED, the Sonar PR window is at zero open
  issues with the gate OK, and every review thread is settled. The
  Dependabot lane (`.github/workflows/dependabot.yml` arming
  `gh pr merge --auto` once CI passes) is the one deliberate exception
  and stays as documented.
- SonarCloud must be spotless for a PR to merge — and the quality gate
  passing is necessary, NOT sufficient: the free-tier gate tolerates
  3 % duplication on new code, lets code smells through, and cannot be
  customized, so the real bar is ours, held in review. That bar is
  zero on BOTH windows — new code and overall alike: zero open issues
  of every kind (bugs, code smells, vulnerabilities) across the whole
  project, 0 % duplicated lines across the whole codebase, and 100 %
  coverage (within the exclusions `sonar-project.properties`
  declares). A Sonar finding is handled like a lint error — the code
  adapts, or the divergence is settled as a documented verdict — never
  merged over.
- Homey App Store releases: write the user-facing changelog entry into
  `.homeychangelog.json` under the NEW version key (all 13 locales —
  the com.melcloud set), bump `version` in `.homeycompose/app.json`,
  align `package.json` via `npm version X.Y.Z --no-git-tag-version`,
  run `homey:validate` to regenerate `app.json`, and land it all
  through a PR. Then tag `vX.Y.Z` and publish a GitHub release:
  `publish.yml` fires on release-published (environment `homey`,
  `HOMEY_PAT`) and pushes to the App Store; its second job then
  prints, in the run's summary, the page of the build to publish from
  Developer Tools. Fallback when the secret is
  stale (`The access token provided is invalid`): `homey app publish`
  from an authenticated CLI — answer NO to the version prompt (a yes
  bumps and rewrites app.json) and let the changelog come from
  `.homeychangelog.json`.
- Store submissions: a rejected version number cannot be resubmitted —
  bump the patch version.
