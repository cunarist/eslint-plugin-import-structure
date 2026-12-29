import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

import { exportPathsOf, findExportsConfig, resolveExportPath } from "./exports.ts";

/** A package whose `exports` holds the odd keys and targets Node.js allows. */
const DIR: string = fileURLToPath(new URL("../testing/fixture/exports/node", import.meta.url));

/** The `exports` paths that lead to a file of the package. */
function pathsOf(file: string): string[] {
  const config = findExportsConfig(`${DIR}/${file}`);
  return config === null ? [] : exportPathsOf(config, `${DIR}/${file}`);
}

describe("exportPathsOf", () => {
  it("needs a character in place of the star, as Node.js does", () => {
    expect(pathsOf("src/internal.ts")).toEqual(["./internal"]);
    expect(pathsOf("src/internals.ts")).toEqual([]);
  });

  it("ignores a key with 2 stars", () => {
    expect(pathsOf("src/a/two.ts")).toEqual(["./a/two"]);
  });

  it("stops a list at its first path", () => {
    expect(pathsOf("lib/first.ts")).toEqual(["./list"]);
    expect(pathsOf("lib/second.ts")).toEqual([]);
  });

  it("stops at the default condition", () => {
    expect(pathsOf("lib/early.ts")).toEqual(["./order"]);
    expect(pathsOf("lib/default.ts")).toEqual(["./order"]);
    expect(pathsOf("lib/late.ts")).toEqual([]);
  });

  it("names the pattern itself when the target has no star", () => {
    expect(pathsOf("lib/same.ts")).toEqual(["./same/*"]);
  });

  it("leaves out targets Node.js rejects, and package.json", () => {
    expect(pathsOf("lib/up.ts")).toEqual([]);
    expect(pathsOf("node_modules/dep/index.ts")).toEqual([]);
    expect(pathsOf("package.json")).toEqual([]);
  });
});

describe("resolveExportPath", () => {
  it("prefers an exact key, then the most specific pattern", () => {
    const config = findExportsConfig(`${DIR}/x.ts`);
    expect(config).not.toBeNull();
    if (config !== null) {
      expect(resolveExportPath(config, "./list")).toEqual([`${DIR}/lib/first.ts`]);
      expect(resolveExportPath(config, "./same/any")).toEqual([`${DIR}/lib/same.ts`]);
      expect(resolveExportPath(config, "./internals")).toEqual([]);
    }
  });
});
