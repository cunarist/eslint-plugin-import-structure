# import-structure/no-cross-entry-import

📝 Disallow a `package.json` `exports` entry from loading a module that has its own entry.

💼 This rule is enabled in the 📦 `exports` [config](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

Tree shaking does not always work. A bundler keeps a module that might have
side effects, such as one that registers a custom element, and a page without
a bundler loads every import as written. So each entry in `package.json`
`exports` must load only what it needs. A module with an entry of its own is
there for consumers to import by itself, and no other entry may load it for
them, whether it imports the module directly or through other files.

```json
{
  "name": "my-package",
  "exports": {
    ".": "./src/index.ts",
    "./format": "./src/format.ts",
    "./charts/*": "./src/charts/*.ts",
    "./charts/scale": null
  }
}
```

- Fires in every file an `exports` key leads to, the package root included,
  once per import, at the import that starts the chain. The message names the
  files in between.
- Reads `exports` the way Node.js does: exact keys, `*` patterns, conditions,
  and `null` targets, which close a path. An entry added later counts by
  itself. Files behind the conditions of one key are one entry.
- Follows relative paths, `#` aliases, and the package's own name from file to
  file, and never goes into other packages. A `#` alias that leads through
  conditions is not followed.
- Type-only imports and exports load nothing, so they are fine. Under
  `verbatimModuleSyntax`, `import { type A } from "./a.ts"` still loads the
  file, which typescript-eslint's `no-import-type-side-effects` covers. A
  `.d.ts` file loads nothing at all.
- A dynamic `import()` is fine too, since it loads nothing until it runs.
- Only `import` and `export` statements are followed, not `require()`.
- Any file with an entry counts, such as a style sheet, except `package.json`,
  whose key is there for tools.
- `exports` must lead to the source files. Where it leads to build output, such
  as `./dist/index.js`, no source file is an entry and the rule stays silent.
- To fix a report, move the shared code into a file no key leads to, or close
  its path with a `null` target.

Examples of **incorrect** code for this rule:

```ts
// in ./src/index.ts
export { format } from "./format.ts";
// in ./src/charts/bar.ts, where ./src/theme.ts imports ./src/format.ts
import { theme } from "../theme.ts";
```

Examples of **correct** code for this rule:

```ts
// in ./src/index.ts
import type { FormatOptions } from "./format.ts";
// in ./src/charts/bar.ts
import { scale } from "./scale.ts";
```

## When Not To Use It

If your entries build on each other on purpose, turn this rule off.
