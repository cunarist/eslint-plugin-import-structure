# import-structure/no-root-subpath-import

📝 Disallow the package root from loading a module that has its own path in `package.json` `exports`.

💼 This rule is enabled in the 📦 `exports` [config](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

A package that gives a module its own path in `exports`, such as
`my-package/button`, does so to let a consumer load only that module. When the
package root loads the module too, `import "my-package"` pulls it in for
everyone, and tree shaking may not take it back out. This rule keeps the root
free of every such module, whether the root imports it itself or loads it
through other files.

```json
{
  "name": "my-package",
  "exports": {
    ".": "./src/index.ts",
    "./components/*": "./src/components/*.ts",
    "./components/registry": null
  }
}
```

- Fires only in the file the `.` key leads to, once per import, at the import
  that starts the chain. The message names the files in between.
- Reads `exports` the way Node.js does: exact keys, `*` patterns, conditions,
  and `null` targets, which close a path. A path added later counts by itself.
- Follows relative paths, `#` aliases, and the package's own name from file to
  file, and never goes into other packages. A `#` alias that leads through
  conditions is not followed.
- Type-only imports and exports load nothing, so they are fine. Under
  `verbatimModuleSyntax`, `import { type A } from "./a.ts"` still loads the
  file, which typescript-eslint's `no-import-type-side-effects` covers.
- A dynamic `import()` is fine too, since it loads nothing until it runs.
- `exports` must lead to the source files. Where it leads to build output, such
  as `./dist/index.js`, no source file is the root and the rule stays silent.

Examples of **incorrect** code for this rule:

```ts
// in ./src/index.ts
export { Button } from "./components/button.ts";
// ./src/theme.ts imports ./components/button.ts
export { theme } from "./theme.ts";
```

Examples of **correct** code for this rule:

```ts
// in ./src/index.ts
export type { ButtonSize } from "./components/button.ts";
export { register } from "./components/registry.ts";
```

## When Not To Use It

If your package root is meant to load everything, turn this rule off.
