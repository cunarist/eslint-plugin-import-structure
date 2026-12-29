import { fixture, spanOf, testRule, type ValidCase } from "#testing";

import { noCrossEntryImportRule } from "./no-cross-entry-import.ts";

/** The root entry of the fixture package. */
const ROOT = fixture("exports/src/root.ts");

/** Code linted as the root entry. */
function inRoot(code: string): ValidCase {
  return { code, filename: ROOT };
}

/** What an error for a module the entry imports itself says. */
interface DirectError {
  messageId: string;
  data: { entry: string; path: string };
}

/** An error for a module an entry, the root unless given, imports itself. */
function direct(path: string, entry = "exports-fixture"): DirectError {
  return { messageId: "direct", data: { entry, path } };
}

const importCasing = 'import { casing } from "./casing.ts";\nexport const x = casing;\n';

const importLibrary = 'export { library } from "./library.ts";\n';

testRule("no-cross-entry-import", noCrossEntryImportRule, {
  valid: [
    // modules without a path of their own, a folder's index and packages included
    inRoot('export { hidden } from "./hidden.ts";\n'),
    inRoot('export { utility } from "./utils";\n'),
    inRoot('import { readFileSync } from "node:fs";\nexport const x = readFileSync;\n'),

    // a null target closes the path a pattern would open
    inRoot('export { draw } from "./icons/draw-helper.ts";\n'),

    // a file that only the same entry leads to, under another condition
    inRoot('export { kind } from "./root-types.ts";\n'),

    // types are gone before anything loads, in the entry and behind it
    inRoot('export type { casing } from "./casing.ts";\n'),
    inRoot('import { type casing } from "./casing.ts";\nexport type X = typeof casing;\n'),
    inRoot('export { plain } from "./plain.ts";\n'),

    // a declaration file loads nothing, as an entry and behind one
    {
      code: 'import { casing } from "./casing.ts";\nexport declare const x: typeof casing;\n',
      filename: fixture("exports/src/declared.d.ts"),
    },
    inRoot('export { native } from "./native.js";\n'),

    // a dynamic import loads nothing until it runs
    inRoot('export const x = (): unknown => import("./casing.ts");\n'),

    // names no file on disk
    inRoot('export { x } from "./missing.ts";\n'),

    // only entries are checked
    { code: importCasing, filename: fixture("exports/src/library.ts") },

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
    // any other entry, behind an exact key or a pattern, and the root as a target
    {
      code: importCasing,
      filename: fixture("exports/src/facade.ts"),
      errors: [direct("exports-fixture/casing", "exports-fixture/facade")],
    },
    {
      code: 'import { kind } from "../root-types.ts";\nexport const x = kind;\n',
      filename: fixture("exports/src/icons/star.ts"),
      errors: [direct("exports-fixture", "exports-fixture/icons/star")],
    },
    // one report per module, however often the entry names it
    {
      ...inRoot('import "./casing.ts";\nexport * from "./casing.ts";\n'),
      errors: [{ ...direct("exports-fixture/casing"), line: 1 }],
    },
    // each import that loads one, even through the same file
    {
      ...inRoot('import "./library.ts";\nexport { show } from "#events";\n'),
      errors: [
        { messageId: "transitive", line: 1 },
        { messageId: "transitive", line: 2 },
      ],
    },
    // through other files, a "#" alias included
    {
      ...inRoot(importLibrary),
      errors: [
        {
          messageId: "transitive",
          data: {
            entry: "exports-fixture",
            path: "exports-fixture/events/show",
            chain: "'src/library.ts' and 'src/events/index.ts'",
          },
          ...spanOf(importLibrary, '"./library.ts"'),
        },
      ],
    },
  ],
});
