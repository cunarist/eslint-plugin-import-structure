---
description: The `modules` config holds exactly the 11 lint rules of the `./lint` entry of the `deno-import-check` JSR package, same names; the CLI was not ported
---

Ported from the `deno-import-check` JSR package 0.9.0, its `./lint` entry
(`src/lint.ts`) only. The `modules` config holds exactly its 11 rules under the
same names, nothing added or removed; `tests/configs.test.ts` pins the list.
Anything that cannot be 1:1 is flagged to the user, not decided
([[plugin-port-exact-deno-rules]]).

**The `exports` config came later.** The user asked on 2026-12-29 for rules
about `package.json` `exports`. `no-duplicate-export-path` follows exports from
file to file, which no ported rule does, so it parses other files with
`oxc-parser`. Oxlint's
`context.languageOptions.parser.parse` only throws "not implemented yet"
(checked with Oxlint 1.87), so a rule cannot borrow the host's parser.
`no-wildcard-export-index` only looks at paths. `no-cross-entry-import` shipped
in 0.14.0 and was removed in 0.15.0, since the user found that it flags real
dependencies, such as a copy button that needs the icon either way. Don't bring
it back. The user also decided that `no-wildcard-export-index` has no
exceptions, not even for the package's root entry, and that
`no-relative-bypass` stays as it is for files in such a folder.

**The CLI was not ported.** It resolved the whole module graph with
`@deno/loader` and reported cycles, `#` aliases sharing a target, and unused
`#` aliases. Oxlint's `import/no-cycle` covers cycles (this repo turns it on in
`configs.project`); nothing covers the alias checks yet. Whether to port the
CLI is an open question for the user.

Deliberate differences from Deno, each forced by Node.js:

- `deno.json` `imports` became `package.json` `imports`; see
  [[node-subpath-imports]].
- Entry points are `index.ts`, not `mod.ts`; see [[index-not-mod]].
- Messages are one ESLint-style sentence; Deno's hints moved to the rule docs.
  `no-barrel-bypass` gained a suggestion to import the entry point, the
  template's way of carrying fix advice.
