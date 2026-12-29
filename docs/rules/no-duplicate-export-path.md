# import-structure/no-duplicate-export-path

📝 Disallow exporting the same thing from more than one package path.

💼 This rule is enabled in the 📦 `exports` [config](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

This rule keeps a package's API clear, with one path for each thing. When
`my-package` and `my-package/casing` both export `toKebab`, code bases end up
with both spellings, editors suggest either one, and removing one of them later
is a breaking change.

```json
{
  "name": "my-package",
  "exports": {
    ".": "./src/index.ts",
    "./casing": "./src/casing.ts"
  }
}
```

- Follows every re-export to the declaration, through files no path leads to,
  so a new name, `export *`, or an import exported by a separate statement
  does not hide a second path. Types count like values.
- `export * as name` repeats the whole module, so it counts as a second path to
  a module with a path of its own, and to every name in it.
- Fires at the re-export, once per export specifier or `export *`. The
  declaration stays silent, since the re-export is what adds the second path.
  When 2 re-exports share a declaration no path leads to, both fire.
- A file that 2 `exports` keys lead to fires once at its top, since lint cannot
  report on `package.json`. Conditions inside one key are one path.
- A `null` target in `exports` closes a path, such as one a `*` pattern opens
  for a helper. A `./*` pattern with a target such as `./src/*.browser.ts`
  behind a condition also opens `./name.browser`, so close `./*.browser`.
- Something re-exported from another package counts as well, but the names
  behind `export * from "other-package"` are unknown and never fire.
- `exports` must lead to the source files. Where it leads to build output, such
  as `./dist/index.js`, the rule stays silent.

Examples of **incorrect** code for this rule:

```ts
// in ./src/index.ts
export { toKebab } from "./casing.ts";
```

Examples of **correct** code for this rule:

```ts
// in ./src/index.ts, where no other path leads to ./src/animations.ts
export { getAnimationNames } from "./animations.ts";
```

## When Not To Use It

If your package offers the same export from several paths on purpose, such as a
root that repeats everything, turn this rule off.
