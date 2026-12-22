import type { TSESTree } from "@typescript-eslint/types";

import { docsUrl, type ExplicitRule } from "#helpers";

/** A side-effect import, `import "m"`, which binds nothing. */
function isBare(node: TSESTree.ImportDeclaration): boolean {
  return node.importKind !== "type" && node.specifiers.length === 0;
}

/** A type-only import of named bindings only, which another one can absorb. */
function isTypeNamed(node: TSESTree.ImportDeclaration): boolean {
  return (
    node.importKind === "type" &&
    node.specifiers.every((specifier) => specifier.type === "ImportSpecifier")
  );
}

/**
 * The declarations in a same-source group that another one in the group can
 * absorb into one valid statement. Bare imports only collapse into each other.
 * Among the rest, a value import absorbs everything, so the first one keeps
 * its place. With no value import left, only type-only named imports merge,
 * since `import type A, { B }` is not valid TypeScript.
 */
function mergeableImports(group: TSESTree.ImportDeclaration[]): TSESTree.ImportDeclaration[] {
  const bare = group.filter((node) => isBare(node));
  const bound = group.filter((node) => !isBare(node));
  const firstValue = bound.find((node) => node.importKind !== "type");
  const absorbed =
    firstValue === undefined
      ? bound.filter((node) => isTypeNamed(node)).slice(1)
      : bound.filter((node) => node !== firstValue);
  return [...bare.slice(1), ...absorbed];
}

/**
 * `no-duplicate-import-source` - rejects separate static import declarations
 * with the same module specifier. Re-exports and dynamic imports are
 * different operations and are left alone.
 *
 * Only duplicates that can become one valid statement are reported. A bare
 * import stays beside imports that bind something, since a type-only import
 * is erased and folding the bare one into it would drop the side effect. A
 * type-only default or namespace import stays beside a type-only named one,
 * because TypeScript rejects `import type A, { B }`.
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
