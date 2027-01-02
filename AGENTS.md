# Agent Guidelines for Markdown Transform

Guidelines for AI coding agents, the people using them, and reviewers, human or agent,
working on markdown-transform. Read [README.md](README.md), [DEVELOPERS.md](DEVELOPERS.md)
and [MIGRATION.md](MIGRATION.md) as well.

This is the one file of instructions for agents in this repo.
`.github/copilot-instructions.md` only points here: add new guidance to this file.

## What this repo is

Parsers and converters between markdown text, HTML and three document models
(CommonMark, CiceroMark and TemplateMark), each defined by a Concerto model and
serialised as JSON. It is an npm workspace monorepo in TypeScript, for Node 22 or later
and for browsers. All packages are released together, with the same version.

| Package | What it does |
| --- | --- |
| `packages/markdown-common` | Markdown to and from the CommonMark DOM. Holds the Concerto models, and is built first |
| `packages/markdown-it-cicero`, `packages/markdown-it-template` | markdown-it plugins: the syntax of CiceroMark and TemplateMark |
| `packages/markdown-cicero` | CommonMark to and from CiceroMark: agreements, with clauses, variables and formulas |
| `packages/markdown-template` | Template text to and from TemplateMark, typed against the template's Concerto model |
| `packages/markdown-html` | CiceroMark to and from HTML |
| `packages/markdown-transform` | `transform()`, which finds a route between any two formats. The graph is in `src/builtinTransforms.ts` |
| `packages/markdown-cli` | The `markus` command line. Node only, CommonJS only |
| `e2e/` | Playwright tests of the browser builds. Not published |

Merging a template with data, evaluating formulas and conditions, and formatting values
belong in [template-engine](https://github.com/accordproject/template-engine), not here.

## Development

- **Build before you test.** Jest compiles a package's own `src/`, but loads the other
  packages from their built `lib/`. Run `npm run build` at the root first, and again
  after you change a package that others use. Otherwise you test old code.
- **Work on one package** with `npm run build` and `npx jest` in its folder. Before you
  finish, run the checks at the root.
- **The network matters.** `npm ci` ends by downloading models from
  `models.accordproject.org`, and the `#acceptance` test in `markdown-transform` fetches
  one too. Without access to that host, use `npm ci --ignore-scripts` (the generated
  models are committed), expect that one test to fail, and say so in the PR.
- **Scripts and tests run on Windows, macOS and Linux** in CI. Build paths with `path`,
  and allow for both line endings.
- **Write new source in TypeScript.** The compiler settings are loose on purpose
  (`strict: false`), and `any` is common in the visitors. Don't tighten types in code
  you aren't otherwise changing.
- **No formatting-only changes** to code you aren't otherwise changing.

## Before you open a pull request

1. **Run `npm run build`, then `npm test`** at the root. The build ends with a smoke test
   of the ES module builds. `npm test` runs the licence-header check, then lint, build
   and Jest in each package.
2. **Run `npm run test:e2e`** if you changed the build, dependencies, or code that runs
   in a browser. It tests the built files, so build first.
3. **Add a test that fails without your change,** including the edge cases (empty
   blocks, nesting, unusual input), not only the case in the issue.
4. **Update snapshots on purpose.** Run `npm run test:updateSnapshot` in
   `markdown-common`, `markdown-cicero` or `markdown-html`, then read every changed
   line. Each one should follow from your fix.
5. **Search open and merged PRs and issues first.** If one already covers the same fix,
   say how yours differs, or help there instead.
6. **Say what you ran** in the PR description: the commands and the number of passing
   tests.

## Changing a parser or converter

- **Fix the cause in the lowest package that has it.** Syntax belongs in the
  markdown-it plugins, CommonMark handling in `markdown-common`, and so on up the table.
  Don't correct one package's output in another.
- **Check both directions.** Most formats convert both ways, with separate rules for
  each. If you add or change a node, update both, and test the round trip.
- **The output must be valid against its Concerto model.** Every node needs its `$class`,
  and block and inline nodes can only go where the model allows them (#640). Keep empty
  `nodes` arrays: validation needs them (#652).
- **Use the models' constants,** such as `CommonMarkModel.NAMESPACE`, rather than writing
  a namespace and version by hand. Detect a kind of node from the model's own fields,
  not from how its name looks (#637).
- **Check every kind of property in template blocks.** In `TypeVisitor.ts`, `{{#if}}` keeps
  the parent's scope. `{{#optional}}` keeps it for primitives and enums, but uses the
  nested type's scope for concepts. Concerto's `isPrimitive()` is false for an enum. Test
  the `{{else}}` branch too (#683, #684).
- **Keep formula names stable.** They are a hash of the formula's code.

## Generated files

- **`packages/markdown-common/src/externalModels/` is generated** by `npm run models:get`
  from the list in `scripts/external/models.json`. Don't edit it by hand. A change to a
  model starts in [models](https://github.com/accordproject/models); here, change the
  version in the list, regenerate, and commit the result.
- **Never commit `lib/`** or compiled test files (#665).

## Browser and package builds

Each library package ships three builds in `lib/`: CommonJS, `lib/esm/` for Node and
`lib/esm-browser/` for bundlers.

- **Load dependencies with `import`, not `require()`.** Bundlers can't follow a
  `require()` call, and the smoke test fails on one. The only exception is `jsdom`, in
  `markdown-html`.
- **Keep Node out of library code.** In the browser build, Node's built-in modules and
  `jsdom` are replaced with empty modules, and `process` doesn't exist. Use plain
  JavaScript, or a browser API with a Node fallback, as `markdown-html` does with
  `DOMParser`. Don't add polyfills.
- **Export from the package root.** The `exports` maps allow only `.` and
  `./package.json`. Add new public API to `src/index.ts`, in both the named and the
  default export; don't add paths into `lib/`.
- **Publish only `lib/`.** If you change what a package contains, check it with
  `npm pack --dry-run`.
- **A new package** also goes in the root `build` script (in dependency order),
  `scripts/bump_version.js` and `scripts/smoke-esm.mjs`.

## Dependencies

- **Concerto is a peer dependency** with a caret range, except in the CLI. Change the
  range in every package at once, in both `peerDependencies` and `devDependencies`.
- **Packages here depend on each other at the exact current version.** The publish
  workflow updates those versions; don't change them in a PR.
- **Keep updates small and explain them.** Don't run `npm audit fix` across the repo.
  Say why each new dependency or downgrade is needed.
- **Don't hand-edit `package-lock.json`.** Change dependencies with `npm install`.

## Compatibility

- **Changed output is a behaviour change,** even when it is a fix. Apps store these
  documents as JSON and display the HTML. Say in the PR what changes, with a before and
  after, so it reaches the release notes.
- **These are breaking changes:** rejecting input that used to parse, removing an export,
  and moving to a new version of a model. They need a `!` in the commit type and a
  section in [MIGRATION.md](MIGRATION.md).

## Commits and pull requests

- Commit messages and PR titles use the
  [Accord Project format](https://github.com/accordproject/techdocs/blob/main/DEVELOPERS.md#commit-message-format):
  `type(scope): description`, where the scope is the package
  (`fix(markdown-template): ...`).
- Every commit needs a DCO sign-off (`git commit --signoff`) whose name and email match
  the commit author.
- Keep each PR to one change, and fill in the
  [pull request template](.github/pull_request_template.md).
- New source files start with the Apache 2.0 header in [HEADER](HEADER).
- Say in the PR if an AI tool helped, and check its output yourself, as the AI usage
  policy in [techdocs](https://github.com/accordproject/techdocs) asks.
- If this is your first contribution, CI waits for a maintainer to approve it. That is
  expected.

## Reviewing

For reviewers, human or agent:

1. **Read the existing reviews, and look for other PRs on the same issue,** before
   reviewing the code. A maintainer's request that isn't addressed at the current head
   matters more than a new finding.
2. **Ask whether it is the right change before whether the code is right.** Check that
   it is in the right package, and that it belongs here rather than in template-engine,
   Concerto or the models.
3. **Trace the reported case through the new code by hand,** and check that a test fails
   without the change.
4. **Read the snapshot changes.** A large snapshot update can hide a regression. Ask
   about any line the PR doesn't explain.
5. **Look for the same gap nearby:** the opposite direction, the other block types, and
   enums, concepts, arrays and relationships as well as primitives. #684 fixed for enums
   what #683 had fixed for primitives.
6. **Flag behaviour changes for the release notes:** changed output, new rejections and
   changed error messages.
7. Check the usual items: browser safety, unexplained dependencies, licence headers,
   DCO sign-off, and that the PR is one change.
