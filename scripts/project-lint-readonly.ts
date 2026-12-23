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

/** A node that names a type or heritage expression, which may be a Readonly collection. */
type NamedExpression = TSESTree.Expression | TSESTree.EntityName;

/**
 * Whether a name is a Readonly collection type, bare or as `globalThis.X`,
 * in a type reference (`TSQualifiedName`) or heritage clause
 * (`MemberExpression`).
 */
function isReadonlyTypeName(name: NamedExpression): boolean {
  if (name.type === "Identifier") {
    return READONLY_TYPE_NAMES.has(name.name);
  }
  if (name.type === "TSQualifiedName") {
    return (
      name.left.type === "Identifier" &&
      name.left.name === "globalThis" &&
      READONLY_TYPE_NAMES.has(name.right.name)
    );
  }
  return (
    name.type === "MemberExpression" &&
    !name.computed &&
    name.object.type === "Identifier" &&
    name.object.name === "globalThis" &&
    name.property.type === "Identifier" &&
    READONLY_TYPE_NAMES.has(name.property.name)
  );
}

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
 * types, bare or as `globalThis.X`, in type references, `extends` and
 * `implements`. Immutability is not enforced here, so the keyword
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
    function checkHeritage(node: TSESTree.TSClassImplements | TSESTree.TSInterfaceHeritage): void {
      if (isReadonlyTypeName(node.expression)) {
        context.report({ node, messageId: "readonly" });
      }
    }
    return {
      PropertyDefinition: checkModifier,
      TSAbstractPropertyDefinition: checkModifier,
      TSIndexSignature: checkModifier,
      TSParameterProperty: checkModifier,
      TSPropertySignature: checkModifier,
      TSClassImplements: checkHeritage,
      TSInterfaceHeritage: checkHeritage,
      TSTypeReference(node: TSESTree.TSTypeReference): void {
        if (isReadonlyTypeName(node.typeName)) {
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
