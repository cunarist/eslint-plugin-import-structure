import { testRule } from "#testing";

import { restrictedTypesRule } from "./project-lint-readonly.ts";

const READONLY = { messageId: "readonly" };

testRule("restricted-types", restrictedTypesRule, {
  valid: [
    // allows mutable types and members
    "interface Box { items: string[]; table: Map<string, number>; seen: Set<string>; }\n",

    // allows a member access that only shares the name
    "const names = ReadonlyArray;\n",
  ],
  invalid: [
    // rejects the readonly modifier and type operator
    {
      code: "interface Box { readonly a: readonly string[]; }\n",
      errors: [READONLY, READONLY],
    },

    // rejects the readonly collection types
    {
      code: "type A = ReadonlyArray<string>;\ntype M = ReadonlyMap<string, number>;\ntype S = ReadonlySet<string>;\n",
      errors: [READONLY, READONLY, READONLY],
    },

    // rejects them nested in a signature
    {
      code: "function pick(items: ReadonlyArray<string>): ReadonlySet<string> { return new Set(items); }\n",
      errors: [READONLY, READONLY],
    },
  ],
});
