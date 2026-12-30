# import-structure/no-wildcard-export-index

📝 Disallow an index file at the top of a folder a wildcard `package.json` `exports` path points into.

💼 This rule is enabled in the 📦 `exports` [config](https://github.com/cunarist/eslint-plugin-import-structure#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

A wildcard path such as `"./events/*": "./src/events/*.ts"` gives every file of
a folder its own import path, so a consumer loads only the files it names. An
index file at the top of that folder pulls in every one of them at once, which
defeats per-file imports wherever tree shaking does not work well. Without it,
consumers and the package's own code import the specific file they need.

```json
{
  "name": "my-package",
  "exports": {
    "./events/*": "./src/events/*.ts",
    "./widgets/*": "./src/widgets/*/index.ts"
  }
}
```

- Fires once at the top of an `index` file, such as `index.ts` or `index.js`,
  that sits right in a folder a `*` target points into, whatever the file holds.
  An `index.d.ts` loads nothing, so it is left alone. The folder is
  the part of the target before its `*`, so `./src/widgets/*/index.ts` points
  into `src/widgets`.
- Index files in subfolders stay allowed, such as
  `./src/widgets/button/index.ts`. With
  [`no-parent-import`](no-parent-import.md) from the `modules` config on, they
  cannot reach back up by a relative path.
- A `null` target closes the path of an index file, but not the way to it from
  inside the package, so `"./events/index": null` does not silence the rule.
- A key whose target is `null` points into no folder.
- `exports` must lead to the source files. Where it leads to build output, such
  as `./dist/*.js`, the rule stays silent for the source files.
- An alias to such an index file, such as `"#events": "./src/events/index.ts"`,
  goes away with it.

Two layouts need a change before they pass, and neither has an exception.

**The root entry sits in a wildcard folder.** With `".": "./src/index.ts"`
beside `"./*": "./src/*.ts"`, the root entry is itself an index file over
exported files. Give it another name, such as `./src/main.ts`, and a `null` key
for the path the wildcard then opens to it, such as `"./main": null`.

**The wildcard folder sits in the area of an alias.** With
`"#lib": "./src/index.ts"` owning `src`,
[`no-relative-bypass`](no-relative-bypass.md) lets `src/main.ts` reach the
subfolder `src/events` only through `./events/index.ts`, which this rule bans.
Import the file through an alias of its own or through the package's own name
instead, never by a relative path.

```ts
// in ./src/main.ts
import { ShowEvent } from "./events/show.ts"; // ❌ no-relative-bypass
import { ShowEvent } from "my-package/events/show"; // ✅
```

Examples of **incorrect** code for this rule:

```ts
// in ./src/events/index.ts
export * from "./hide.ts";
export * from "./show.ts";
```

Examples of **correct** code for this rule:

```ts
// in ./src/events/show.ts
export class ShowEvent extends Event {}
// in ./src/widgets/button/index.ts
export { Button } from "./button.ts";
```

## When Not To Use It

If your package offers a folder both file by file and as a whole on purpose,
turn this rule off.
