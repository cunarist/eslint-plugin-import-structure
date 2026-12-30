import { fixture, testRule, type ValidCase } from "#testing";

import { noWildcardExportIndexRule } from "./no-wildcard-export-index.ts";

const code = "export const thing = 1;\n";

/** A module at a path of the fixture package `exports/<path>`. */
function at(path: string): ValidCase {
  return { code, filename: fixture(`exports/${path}`) };
}

/** The error for an index file in a folder `path` exports file by file. */
function error(path: string, name = "index.ts"): { messageId: string; data: object } {
  return { messageId: "index", data: { path, name } };
}

testRule("no-wildcard-export-index", noWildcardExportIndexRule, {
  valid: [
    // the other files of the folder, and index files in its subfolders
    at("src/events/show.ts"),
    at("src/events/index.test.ts"),
    at("src/events/inner/index.ts"),
    at("wildcard/widgets/button/index.ts"),

    // folders no pattern points into, a parent and a similar name included
    at("src/index.ts"),
    at("src/utils/index.ts"),
    at("src/events-extra/index.ts"),

    // a pattern without a target opens no folder, nor does one file behind it
    at("wildcard/closed/index.ts"),
    at("wildcard/single/index.ts"),

    // a package without exports, or whose exports lead to build output
    { code, filename: fixture("src/index.ts") },
    { code, filename: "index.ts" },
  ],
  invalid: [
    // even when a null target closes the path of the index file itself
    { ...at("src/events/index.ts"), errors: [error("exports-fixture/events/*")] },

    // whatever its extension, and once however much it holds
    {
      code: `${code}${code.replace("thing", "other")}`,
      filename: fixture("exports/src/events/index.js"),
      errors: [error("exports-fixture/events/*", "index.js")],
    },

    // a folder of folders, whose own index files stay allowed
    { ...at("wildcard/widgets/index.tsx"), errors: [error("wildcard/widgets/*", "index.tsx")] },

    // the package's own root entry, although an exact key names it
    { ...at("wildcard/src/index.ts"), errors: [error("wildcard/*")] },

    // behind a condition, and with a `*` in the middle of a file name
    { ...at("wildcard/browser/index.ts"), errors: [error("wildcard/icons/*")] },
    { ...at("wildcard/shapes/index.ts"), errors: [error("wildcard/shapes/*")] },
  ],
});
