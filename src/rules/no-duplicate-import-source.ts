import type { TSESTree } from "@typescript-eslint/types";

import { docsUrl, type ExplicitRule } from "#helpers";

/** A side-effect import, `import "m"`, which binds nothing. */
function isBare(node: TSESTree.ImportDeclaration): boolean {
  return node.importKind !== "type" && node.specifiers.length === 0;
}

/**
 * The declarations in a same-source group that another one in the group can
 * absorb. Bare imports only collapse into each other. Among the rest, a value
 * import absorbs everything, so the first one keeps its place, and with no
 * value import the type-only imports collapse into the first.
 */
function mergeableImports(group: TSESTree.ImportDeclaration[]): TSESTree.ImportDeclaration[] {
  const bare = group.filter((node) => isBare(node));
  const bound = group.filter((node) => !isBare(node));
  const firstValue = bound.find((node) => node.importKind !== "type");
  const absorbed =
    firstValue === undefined ? bound.slice(1) : bound.filter((node) => node !== firstValue);
  return [...bare.slice(1), ...absorbed];
}

/**
 * `no-duplicate-import-source` - rejects separate static import declarations
 * with the same module specifier. Re-exports and dynamic imports are
 * different operations and are left alone.
 *
 * A bare import beside imports that bind something is the exception. A
 * type-only import is erased, so folding the bare import into it would drop
 * the side effect that registers a custom element or installs a polyfill.
 * Those say different things and both have to stay.
 */
export const noDuplicateImportSourceRule: ExplicitRule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow separate import declarations from the same source",
      url: docsUrl("no-duplicate-import-source"),
    },
    schema: [],
    messages: {
      duplicate: "Import source '{{specifier}}' is duplicated.",
    },
  },
  create(context) {
    const groups: Map<string, TSESTree.ImportDeclaration[]> = new Map();
    return {
      ImportDeclaration(node: TSESTree.ImportDeclaration): void {
        const specifier = node.source.value;
        const group = groups.get(specifier) ?? [];
        group.push(node);
        groups.set(specifier, group);
      },
      "Program:exit"(_node: TSESTree.Program): void {
        for (const [specifier, group] of groups) {
          for (const node of mergeableImports(group)) {
            context.report({ node: node.source, messageId: "duplicate", data: { specifier } });
          }
        }
      },
    };
  },
};
