/**
 * The `project` plugin's `restricted-types` rule, which bans the TypeScript
 * `readonly` modifier and type operator.
 *
 * @module
 */

import type { TSESTree } from "@typescript-eslint/types";

import type { ProjectRule } from "./project-lint-types.ts";

/** The type names `restricted-types` rejects, which `T[]`, `Map` and `Set` replace. */
const READONLY_TYPE_NAMES: Set<string> = new Set<string>([
  "ReadonlyArray",
  "ReadonlyMap",
  "ReadonlySet",
]);

/** A node that may carry a `readonly` modifier. */
type ReadonlyCarrier =
  | TSESTree.PropertyDefinition
  | TSESTree.TSAbstractPropertyDefinition
  | TSESTree.TSIndexSignature
  | TSESTree.TSParameterProperty
  | TSESTree.TSPropertySignature;

/**
 * `restricted-types` - rejects the `readonly` modifier on members, index
 * signatures and parameter properties, the `readonly` type operator on array
 * and tuple types, and the `ReadonlyArray`, `ReadonlyMap` and `ReadonlySet`
 * type references. Immutability is not enforced here, so the keyword
 * only adds noise, and `typescript/prefer-readonly` would ask for it.
 */
export const restrictedTypesRule: ProjectRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Disallow the readonly keyword and Readonly collection types" },
    schema: [],
    messages: { readonly: "Do not use the readonly keyword or a Readonly collection type." },
  },
  create(context) {
    function checkModifier(node: ReadonlyCarrier): void {
      if (node.readonly) {
        context.report({ node, messageId: "readonly" });
      }
    }
    return {
      PropertyDefinition: checkModifier,
      TSAbstractPropertyDefinition: checkModifier,
      TSIndexSignature: checkModifier,
      TSParameterProperty: checkModifier,
      TSPropertySignature: checkModifier,
      TSTypeReference(node: TSESTree.TSTypeReference): void {
        if (node.typeName.type === "Identifier" && READONLY_TYPE_NAMES.has(node.typeName.name)) {
          context.report({ node, messageId: "readonly" });
        }
      },
      TSTypeOperator(node: TSESTree.TSTypeOperator): void {
        if (node.operator === "readonly") {
          context.report({ node, messageId: "readonly" });
        }
      },
    };
  },
};
