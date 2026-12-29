import type { TSESTree } from "@typescript-eslint/types";

import {
  docsUrl,
  entitiesOf,
  type ExplicitRule,
  exportedFiles,
  exportPathsOf,
  type ExportTables,
  exposingFiles,
  findExportsConfig,
  importPath,
  normalizePath,
  parseModule,
  ROOT_PATH,
  separatePath,
  spanLocation,
} from "#helpers";

/**
 * `no-duplicate-export-path` - gives every exported entity one import path.
 * Reports a file that several `package.json` `exports` paths lead to, and a
 * re-export of something another path already exposes. The declaration itself
 * stays silent, since the re-export is what adds the second path.
 */
export const noDuplicateExportPathRule: ExplicitRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow exporting the same thing from more than one package path",
      url: docsUrl("no-duplicate-export-path"),
    },
    schema: [],
    messages: {
      entity: "'{{name}}' is already exported from '{{path}}'.",
      file: "This file has more than one export path in package.json: {{paths}}.",
    },
  },
  create(context) {
    return {
      Program(node: TSESTree.Program): void {
        const file = normalizePath(context.filename);
        const config = findExportsConfig(file);
        const paths = config === null ? [] : exportPathsOf(config, file);
        if (config === null || paths.length === 0) {
          return;
        }
        if (paths.length > 1) {
          context.report({
            node,
            loc: { line: 1, column: 0 },
            messageId: "file",
            data: { paths: paths.map((path) => importPath(config, path)).join(", ") },
          });
        }
        const { exports } = parseModule(file, context.sourceCode.text);
        const passedOn = exports.filter((entry) => entry.source !== null);
        if (passedOn.length === 0) {
          return;
        }
        const others = exportedFiles(config).filter(
          (other) => other !== file && separatePath(config, other, paths) !== null,
        );
        const tables: ExportTables = new Map();
        const known = exposingFiles(others, tables);
        for (const entry of passedOn) {
          const repeated = entitiesOf(file, entry, exports, tables).find(({ id }) => known.has(id));
          const other = repeated === undefined ? undefined : known.get(repeated.id);
          if (repeated === undefined || other === undefined) {
            continue;
          }
          const path = importPath(config, separatePath(config, other, paths) ?? ROOT_PATH);
          context.report({
            node,
            loc: spanLocation(context.sourceCode, entry.span),
            messageId: "entity",
            data: { name: repeated.name, path },
          });
        }
      },
    };
  },
};
