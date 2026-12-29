import { fixture, spanOf, testRule, type ValidCase } from "#testing";

import { noRootSubpathImportRule } from "./no-root-subpath-import.ts";

/** The root entry of the fixture package. */
const ROOT = fixture("exports/src/root.ts");

/** Code linted as the root entry. */
function inRoot(code: string): ValidCase {
  return { code, filename: ROOT };
}

/** An error for a module the root imports itself. */
function direct(path: string): { messageId: string; data: { path: string } } {
  return { messageId: "direct", data: { path } };
}

const importCasing = 'import { casing } from "./casing.ts";\nexport const x = casing;\n';

const importLibrary = 'export { library } from "./library.ts";\n';

testRule("no-root-subpath-import", noRootSubpathImportRule, {
  valid: [
    // modules without a path of their own, a folder's index and packages included
    inRoot('export { hidden } from "./hidden.ts";\n'),
    inRoot('export { utility } from "./utils";\n'),
    inRoot('import { readFileSync } from "node:fs";\nexport const x = readFileSync;\n'),

    // a null target closes the path a pattern would open
    inRoot('export { draw } from "./icons/draw-helper.ts";\n'),

    // types are gone before anything loads, in the root and behind it
    inRoot('export type { casing } from "./casing.ts";\n'),
    inRoot('import { type casing } from "./casing.ts";\nexport type X = typeof casing;\n'),
    inRoot('export { plain } from "./plain.ts";\n'),

    // a dynamic import loads nothing until it runs
    inRoot('export const x = (): unknown => import("./casing.ts");\n'),

    // names no file on disk
    inRoot('export { x } from "./missing.ts";\n'),

    // only the root is checked
    { code: importCasing, filename: fixture("exports/src/facade.ts") },

    // a package whose exports lead to build output, and one without exports
    importCasing,
    { code: importCasing, filename: fixture("src/main.ts") },
  ],
  invalid: [
    // an exact path, at the specifier
    {
      ...inRoot(importCasing),
      errors: [{ ...direct("exports-fixture/casing"), ...spanOf(importCasing, '"./casing.ts"') }],
    },
    // a pattern, an extension TypeScript resolves, and the package's own name
    {
      ...inRoot('export { star } from "./icons/star.js";\n'),
      errors: [direct("exports-fixture/icons/star")],
    },
    {
      ...inRoot('import "exports-fixture/casing";\n'),
      errors: [direct("exports-fixture/casing")],
    },
    // one report per module, however often the root names it
    {
      ...inRoot('import "./casing.ts";\nexport * from "./casing.ts";\n'),
      errors: [{ ...direct("exports-fixture/casing"), line: 1 }],
    },
    // through other files, a "#" alias included
    {
      ...inRoot(importLibrary),
      errors: [
        {
          messageId: "transitive",
          data: {
            path: "exports-fixture/events/show",
            chain: "'src/library.ts' and 'src/events/index.ts'",
          },
          ...spanOf(importLibrary, '"./library.ts"'),
        },
      ],
    },
  ],
});
