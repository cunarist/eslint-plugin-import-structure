# eslint-plugin-import-structure

Can the `#billing` module import `#auth` without creating a cycle? With layers you can see the answer, and ESLint enforces it.
This plugin turns the order of your `package.json` `imports` into those layers, and reports upward imports and deep imports into another module's internals.
Works in both [ESLint](https://eslint.org) and [Oxlint](https://oxc.rs/docs/guide/usage/linter).

![package.json imports listing #app, #billing, #auth, #utils in layer order, next to each module drawn as a tree of files behind its index.ts, importing only modules to its right](https://raw.githubusercontent.com/wiki/cunarist/eslint-plugin-import-structure/images/module-layers.svg)

## Why

A cycle compiles fine, then bites at runtime: `ReferenceError: Cannot access 'x' before initialization` in native ESM, or a silent `undefined` from CommonJS output and some bundlers.
Worse, it hides until something shuffles the import order.

Here, each `#` alias is a module with one front door, and the alias order is a one-way layer order.
A module imports only the modules listed below it, so cycles between modules can't form in the first place.
Unlike cycle detectors that walk the whole import graph, each layer rule checks one file against the declared layers, so it stays fast and the error names the alias to fix.

`package.json` becomes your architecture map.

## Install

```sh
vp add -D eslint-plugin-import-structure
# for ESLint, also:
vp add -D eslint typescript-eslint jiti
```

Requires Node.js 22.18+.

## Usage

```ts
// ESLint 9+: eslint.config.ts (needs eslint, typescript-eslint, and jiti)
import plugin from "eslint-plugin-import-structure";
import { parser } from "typescript-eslint";

const ts = { files: ["**/*.ts"], languageOptions: { parser } };
export default [ts, plugin.configs.modules];
```

```ts
// Oxlint, through Vite+: vite.config.ts
import plugin from "eslint-plugin-import-structure";
import { defineConfig } from "vite-plus";

const rules = { ...plugin.configs.modules.rules };
export default defineConfig({
  lint: { jsPlugins: ["eslint-plugin-import-structure"], rules },
});
```

Then declare your modules in `package.json`, top layer first:

```json
{
  "imports": {
    "#billing": "./src/billing/index.ts",
    "#auth": "./src/auth/index.ts",
    "#db": "./src/db/index.ts"
  }
}
```

```ts
// in src/auth/session.ts
import { charge } from "#billing"; // ❌ upward import (enforce-layer-order)
import { query } from "#db"; // ✅ a lower layer, through its alias
import { pool } from "#db/pool.ts"; // ❌ deep import (no-barrel-bypass)

import { x } from "../x.ts"; // ❌ parent path (no-parent-import)
import { hash } from "./hash.ts"; // ✅ a sibling in the same module
```

## Configs and rules

- `modules`: the rules about imports between modules, all at `error`.
- `exports`: the rules about `package.json` `exports`, for published packages.
- `all`: every rule, including rules added later.

No rule takes options.

### Modules

The order of the `#` aliases in `package.json` is the layer order, top first; a module may only import aliases declared below its own.
An alias owns its target, and code outside the owned area reaches it only through the alias.
The rules never depend on folder or file names; an alias may point anywhere.

- An alias to a folder's `index` file (`index.ts`, or any other extension) owns that folder and everything below it. An alias to any other file owns only that file.
- An alias may sit inside another alias's area. The deeper alias owns its part, carved out of the outer area, and the outer alias owns the rest; the two are ordered like any other pair of aliases.
- No 2 aliases may have the same area, such as the same target or 2 `index` files in one folder. `enforce-layer-order` reports an overlap once at the top of every file both own, since lint cannot report on `package.json`.
- Outside an area, any other route to an owned file is a bypass: a deeper alias specifier such as `#a/one.ts` (`no-barrel-bypass`), or a relative path (`no-relative-bypass`, and `prefer-alias-import`, which rewrites a path to the alias's target, in any spelling TypeScript resolves to it).
- Inside an area, siblings are free, and a subfolder is reached only through its direct `index.ts`, like a Rust `mod.rs` (`no-relative-bypass`); a path deeper in the subfolder, a grandchild's `index.ts` included, fires, and a subfolder without an `index.ts` cannot be imported at all.
- `../` is banned in every file, owned or not (`no-parent-import`). Anything above a file needs an alias.
- Files no alias owns need no `index.ts` and no alias, and import `./` siblings and subfolders freely.
- Don't declare `/*` subpath patterns: any use of one that reaches an owned area is a bypass (`no-barrel-bypass`). Entry points are named `index.ts` only (`enforce-mod-file`).

```jsonc
"imports": {
  "#a": "./a/index.ts", // owns a/ and everything below it but a/sub/
  "#a-sub": "./a/sub/index.ts", // owns a/sub/, carved out of #a
  "#f": "./b/f.ts", // owns only b/f.ts; b/g.ts stays unowned
}
```

```ts
// in main.ts, which no alias owns
import { a } from "#a"; // ✅
import { two } from "./a/two.ts"; // ❌ relative path into #a
import { f } from "./b/f.ts"; // ❌ relative path to a file alias; use "#f"
import { g } from "./b/g.ts"; // ✅ unowned
// in a/one.ts, owned by #a
import { two } from "./two.ts"; // ✅ sibling
import { other } from "./other/index.ts"; // ✅ direct subfolder's index.ts
import { deep } from "./other/deep.ts"; // ❌ past ./other/index.ts
import { sub } from "./sub/x.ts"; // ❌ relative path into #a-sub
import { sub } from "#a/sub/x.ts"; // ❌ deeper alias specifier; use "#a-sub"
```

The other rules (import order, duplicate sources, wildcards, absolute paths, self-imports) are not about aliases and apply to every file.

### Exports

Each thing a package exports should have one path, and importing one file of a folder should not load the rest of it.
2 rules check that against the `exports` field.
Both need `exports` to lead to source files, and stay silent where it leads to build output.

```jsonc
"exports": {
  ".": "./src/main.ts",
  "./components/*": "./src/components/*.ts",
  "./components/registry": null, // closed, so only the root exports it
}
```

```ts
// in src/main.ts
export { Button } from "./components/button.ts"; // ❌ a second path for Button (no-duplicate-export-path)
export { register } from "./components/registry.ts"; // ✅

// in src/components/index.ts, whatever it holds
export { Button } from "./button.ts"; // ❌ a barrel over a wildcard folder (no-wildcard-export-index)
```

### Rules

<!-- prettier-ignore-start -->
<!-- begin auto-generated rules list -->

💼 [Configurations](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules) enabled in.\
📦 Set in the `exports` [configuration](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).\
🧭 Set in the `modules` [configuration](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).\
🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).\
💡 Manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

| Name                                                                   | Description                                                                                                   | 💼 | 🔧 | 💡 |
| :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :- | :- | :- |
| [enforce-import-order](docs/rules/enforce-import-order.md)             | Enforce grouped and sorted import declarations and import members                                             | 🧭 | 🔧 |    |
| [enforce-layer-order](docs/rules/enforce-layer-order.md)               | Enforce the order of `package.json` `imports` as the layer order                                              | 🧭 |    |    |
| [enforce-mod-file](docs/rules/enforce-mod-file.md)                     | Enforce `index.ts` as the name of module entry points                                                         | 🧭 |    |    |
| [no-absolute-import](docs/rules/no-absolute-import.md)                 | Disallow absolute paths and `file:` URLs as module specifiers                                                 | 🧭 |    |    |
| [no-barrel-bypass](docs/rules/no-barrel-bypass.md)                     | Disallow `#` specifiers deeper than an alias                                                                  | 🧭 |    | 💡 |
| [no-duplicate-export-path](docs/rules/no-duplicate-export-path.md)     | Disallow exporting the same thing from more than one package path                                             | 📦 |    |    |
| [no-duplicate-import-source](docs/rules/no-duplicate-import-source.md) | Disallow separate import declarations from the same source                                                    | 🧭 |    |    |
| [no-parent-import](docs/rules/no-parent-import.md)                     | Disallow parent-relative module specifiers                                                                    | 🧭 | 🔧 |    |
| [no-relative-bypass](docs/rules/no-relative-bypass.md)                 | Disallow relative specifiers that reach into an alias's area from outside it or past a subfolder's index file | 🧭 |    |    |
| [no-self-import](docs/rules/no-self-import.md)                         | Disallow a module from importing itself                                                                       | 🧭 |    |    |
| [no-wildcard-export-index](docs/rules/no-wildcard-export-index.md)     | Disallow an index file at the top of a folder a wildcard `package.json` `exports` path points into            | 📦 |    |    |
| [no-wildcard-import](docs/rules/no-wildcard-import.md)                 | Disallow namespace imports                                                                                    | 🧭 |    |    |
| [prefer-alias-import](docs/rules/prefer-alias-import.md)               | Require the `#` alias for a module that `package.json` declares                                               | 🧭 | 🔧 |    |

<!-- end auto-generated rules list -->
<!-- prettier-ignore-end -->

License: MIT.
