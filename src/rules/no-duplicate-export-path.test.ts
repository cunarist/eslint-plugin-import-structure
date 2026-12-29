import { fixture, spanOf, testRule, type ValidCase } from "#testing";

import { noDuplicateExportPathRule } from "./no-duplicate-export-path.ts";

/** Code linted as the root entry of the fixture package. */
function inRoot(code: string): ValidCase {
  return { code, filename: fixture("exports/src/root.ts") };
}

/** An error for something another path already exposes. */
function repeated(
  name: string,
  path: string,
): { messageId: string; data: { name: string; path: string } } {
  return { messageId: "entity", data: { name, path: `exports-fixture/${path}` } };
}

const casingCode =
  'export { utility } from "./utils/index.ts";\nexport { casing } from "./casing.ts";\n';

testRule("no-duplicate-export-path", noDuplicateExportPathRule, {
  valid: [
    // things no other path exposes, a namespace and another package included.
    // `utility` also comes from the file behind another condition of the root.
    inRoot('export { utility } from "./utils/index.ts";\n'),
    inRoot('export { draw } from "./icons/draw-helper.ts";\n'),
    inRoot('export { readFileSync } from "node:fs";\nexport * from "node:path";\n'),

    // a new entity, whatever its name
    inRoot('export const casing = "own";\n'),
    inRoot('import { casing } from "./casing.ts";\nexport const x = casing;\n'),

    // the file's own export wins over a name behind `export *`
    inRoot('export * from "./casing.ts";\nexport const casing = "own";\n'),

    // the declaration stays silent, since the re-export adds the second path
    { code: 'export const casing = "kebab";\n', filename: fixture("exports/src/casing.ts") },

    // a file no path leads to may pass anything on
    {
      code: 'export { casing } from "./casing.ts";\n',
      filename: fixture("exports/src/library.ts"),
    },

    // a package whose exports lead to build output, and one without exports
    casingCode,
    { code: casingCode, filename: fixture("src/main.ts") },
  ],
  invalid: [
    {
      ...inRoot(casingCode),
      errors: [{ ...repeated("casing", "casing"), ...spanOf(casingCode, "casing") }],
    },
    // under another name, as a type, and through every name of a module
    {
      ...inRoot('export { casing as style } from "./casing.ts";\n'),
      errors: [repeated("style", "casing")],
    },
    {
      ...inRoot('export type { casing } from "./casing.ts";\n'),
      errors: [repeated("casing", "casing")],
    },
    { ...inRoot('export * from "./casing.ts";\n'), errors: [repeated("casing", "casing")] },

    // as a whole module, or a name inside one
    {
      ...inRoot('export * as style from "./casing.ts";\n'),
      errors: [repeated("style", "casing")],
    },
    {
      ...inRoot('import * as style from "./hidden.ts";\nexport { style };\n'),
      errors: [repeated("style.hidden", "facade")],
    },

    // a declaration file, by the name of the script it describes
    {
      ...inRoot('export type { Declared } from "./declared.js";\n'),
      errors: [repeated("Declared", "declared")],
    },

    // a declaration file wins over a folder of the same name
    {
      ...inRoot('export type { Declared } from "./declared";\n'),
      errors: [repeated("Declared", "declared")],
    },

    // an import passed on by a separate export, by name or as the default
    {
      ...inRoot('import { casing } from "./casing.ts";\nexport { casing };\n'),
      errors: [repeated("casing", "casing")],
    },
    {
      ...inRoot('import { casing } from "./casing.ts";\nexport default casing;\n'),
      errors: [repeated("default", "casing")],
    },

    // through a file no path leads to
    {
      ...inRoot('export { show } from "#events";\n'),
      errors: [repeated("show", "events/show")],
    },

    // two re-exports of one declaration, which no path leads to itself
    {
      ...inRoot('export { hidden } from "./hidden.ts";\n'),
      errors: [repeated("hidden", "facade")],
    },
    {
      ...inRoot('export { default } from "./hidden.ts";\n'),
      errors: [repeated("default", "facade")],
    },

    // one file behind two paths, once at its top
    {
      code: "export const twice = 2;\n",
      filename: fixture("exports/src/twice.ts"),
      errors: [
        {
          messageId: "file",
          data: { paths: "exports-fixture/twice, exports-fixture/again" },
          line: 1,
          column: 1,
        },
      ],
    },
  ],
});
