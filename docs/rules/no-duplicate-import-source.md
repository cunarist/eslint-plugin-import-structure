# import-structure/no-duplicate-import-source

📝 Disallow separate import declarations from the same source.

💼 This rule is enabled in the 🧭 `modules` [config](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

Splitting the imports from one source across several declarations scatters a
file's dependency on that module. Combine them into one declaration.

- Sources are compared exactly as written, so two specifiers that resolve to
  the same file are not assumed equal.
- Only duplicates that can become one valid statement are reported.
- The first import that binds a value keeps its place, and every type-only
  import of that source is reported.
- A bare side-effect import is allowed beside imports that bind something. A
  type-only import is erased, so folding the bare one into it would drop the
  side effect. Two bare imports of one source are reported.
- A type-only default or namespace import is allowed beside a type-only named
  one, because TypeScript rejects `import type A, { B }` and
  `import/no-named-default` forbids `import type { default as A, B }`. Two
  type-only named imports are reported.
- Re-exports and dynamic imports are separate operations and are left alone.

Examples of **incorrect** code for this rule:

```ts
import { parse } from "#utils";
import type { Options } from "#utils";
```

Examples of **correct** code for this rule:

```ts
import { type Options, parse } from "#utils";
```

```ts
import "#element";
import type Element from "#element";
import type { Options } from "#element";
```

## When Not To Use It

Oxlint's `no-duplicate-imports` is close, but it also reports imports that
cannot be merged, such as a type-only default beside a type-only named import. If you prefer that, turn this rule off.
