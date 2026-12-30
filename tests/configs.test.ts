import { describe, expect, it } from "vite-plus/test";

import plugin from "#plugin";

const NAMESPACE = "import-structure";

/** The rules this plugin was ported with. */
const PORTED_RULES: string[] = [
  "enforce-import-order",
  "enforce-layer-order",
  "enforce-mod-file",
  "no-absolute-import",
  "no-barrel-bypass",
  "no-duplicate-import-source",
  "no-parent-import",
  "no-relative-bypass",
  "no-self-import",
  "no-wildcard-import",
  "prefer-alias-import",
];

/** The rules about `package.json` `exports`, added on request after the port. */
const EXPORTS_RULES: string[] = ["no-duplicate-export-path", "no-wildcard-export-index"];

/** The rule ids a config turns on, without the namespace, sorted. */
function idsOf(rules: object | undefined): string[] {
  return Object.keys(rules ?? {})
    .map((id) => id.slice(NAMESPACE.length + 1))
    .toSorted();
}

describe("plugin.rules", () => {
  // A repo-only rule goes in `scripts/project-lint.ts`, never in the published plugin.
  it("holds exactly the ported rules and the exports rules", () => {
    const expected = [...PORTED_RULES, ...EXPORTS_RULES].toSorted();
    expect(Object.keys(plugin.rules ?? {}).toSorted()).toEqual(expected);
  });
});

describe("plugin.configs.all", () => {
  it("turns on every rule in the plugin", () => {
    expect(idsOf(plugin.configs.all.rules)).toEqual(Object.keys(plugin.rules ?? {}).toSorted());
  });

  it("is the modules and exports configs together", () => {
    const { all, exports, modules } = plugin.configs;
    expect(all.rules).toEqual({ ...modules.rules, ...exports.rules });
  });
});

describe("the other configs", () => {
  it("hold their own rules", () => {
    expect(idsOf(plugin.configs.modules.rules)).toEqual(PORTED_RULES);
    expect(idsOf(plugin.configs.exports.rules)).toEqual(EXPORTS_RULES);
  });
});
