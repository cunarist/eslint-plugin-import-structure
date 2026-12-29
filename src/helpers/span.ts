import type { TSESTree } from "@typescript-eslint/types";

import type { TextSpan } from "./module-record.ts";
import type { ExplicitSourceCode } from "./rule.ts";

/** Where a stretch of the linted file starts and ends, for a report's `loc`. */
export function spanLocation(source: ExplicitSourceCode, span: TextSpan): TSESTree.SourceLocation {
  return { start: source.getLocFromIndex(span.start), end: source.getLocFromIndex(span.end) };
}
