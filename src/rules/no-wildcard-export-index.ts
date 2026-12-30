import type { TSESTree } from "@typescript-eslint/types";

import {
  BARREL_STEMS,
  baseName,
  docsUrl,
  type ExplicitRule,
  findExportsConfig,
  importPath,
  normalizePath,
  parentDir,
  stemName,
  wildcardPathInto,
} from "#helpers";

/**
 * `no-wildcard-export-index` - bans an index file at the top of a folder a
 * `*` pattern in `package.json` `exports` points into. Such a barrel loads
 * every entry of the folder at once, which per-file entries exist to avoid.
 * The package's own root entry is no exception. Subfolders keep theirs.
 */
export const noWildcardExportIndexRule: ExplicitRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow an index file at the top of a folder a wildcard `package.json` `exports` path points into",
      url: docsUrl("no-wildcard-export-index"),
    },
    schema: [],
    messages: {
      index: "'{{path}}' exports this folder file by file, so it must not have an '{{name}}'.",
    },
  },
  create(context) {
    return {
      Program(node: TSESTree.Program): void {
        const file = normalizePath(context.filename);
        const config = BARREL_STEMS.includes(stemName(file)) ? findExportsConfig(file) : null;
        const path = config === null ? null : wildcardPathInto(config, parentDir(file));
        if (config !== null && path !== null) {
          context.report({
            node,
            loc: { line: 1, column: 0 },
            messageId: "index",
            data: { path: importPath(config, path), name: baseName(file) },
          });
        }
      },
    };
  },
};
