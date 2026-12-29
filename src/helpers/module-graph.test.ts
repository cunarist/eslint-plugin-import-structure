import { describe, expect, it } from "vite-plus/test";

import { entitiesOf } from "./module-graph.ts";
import { parseModule } from "./module-record.ts";

/** The ids of what `code` exports when it sits in `file`, which need not exist. */
function idsOf(file: string, code: string): string[] {
  const { exports } = parseModule(file, code);
  return exports
    .flatMap((entry) => entitiesOf(file, entry, exports, new Map()))
    .map(({ id }) => id);
}

describe("entitiesOf", () => {
  it("keeps files that do not exist apart by their folder", () => {
    const code = 'export type { Props } from "./types.js";\n';
    expect(idsOf("/none/a/index.ts", code)).toEqual(["/none/a/types.js#Props"]);
    expect(idsOf("/none/b/index.ts", code)).toEqual(["/none/b/types.js#Props"]);
  });

  it("names another package by its specifier, wherever the file is", () => {
    const code = 'export { join } from "node:path";\n';
    expect(idsOf("/none/a/index.ts", code)).toEqual(["node:path#join"]);
  });
});
