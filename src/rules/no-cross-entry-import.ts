import type { TSESTree } from "@typescript-eslint/types";

import {
  docsUrl,
  type ExplicitRule,
  exportPathsOf,
  type ExportsConfig,
  findExportsConfig,
  findLoadChain,
  importPath,
  isInsideDir,
  normalizePath,
  parseModule,
  resolveModule,
  separatePath,
  spanLocation,
} from "#helpers";

/** A file as messages name it, relative to its package when inside it. */
function shortName(config: ExportsConfig, file: string): string {
  return isInsideDir(file, config.configDir) ? file.slice(config.configDir.length + 1) : file;
}

/**
 * `no-cross-entry-import` - keeps every file `package.json` `exports` leads
 * to free of the other ones, whether it imports them directly or loads them
 * through other files. Tree shaking does not always work, so each entry must
 * load only what it needs. Reports at the import that starts the chain.
 */
export const noCrossEntryImportRule: ExplicitRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a `package.json` `exports` entry from loading a module that has its own entry",
      url: docsUrl("no-cross-entry-import"),
    },
    schema: [],
    messages: {
      direct: "'{{entry}}' must not import '{{path}}', which has its own export entry.",
      transitive:
        "'{{entry}}' must not load '{{path}}', which has its own export entry, through {{chain}}.",
    },
  },
  create(context) {
    return {
      Program(node: TSESTree.Program): void {
        const file = normalizePath(context.filename);
        const config = findExportsConfig(file);
        const ownPaths = config === null ? [] : exportPathsOf(config, file);
        const [entry] = ownPaths;
        if (config === null || entry === undefined) {
          return;
        }
        // Nothing the entry itself loads is a detour, so no search goes back through it.
        const cleared: Set<string> = new Set([file]);
        for (const { specifier, span } of parseModule(file, context.sourceCode.text).loads) {
          const start = resolveModule(file, specifier);
          const chain =
            start === null
              ? null
              : findLoadChain(
                  start,
                  cleared,
                  (loaded) => separatePath(config, loaded, ownPaths) !== null,
                );
          const target = chain?.at(-1);
          const path = target === undefined ? null : separatePath(config, target, ownPaths);
          if (chain === null || path === null) {
            continue;
          }
          const through = chain.slice(0, -1).map((step) => `'${shortName(config, step)}'`);
          context.report({
            node,
            loc: spanLocation(context.sourceCode, span),
            messageId: through.length === 0 ? "direct" : "transitive",
            data: {
              entry: importPath(config, entry),
              path: importPath(config, path),
              chain: through.join(" and "),
            },
          });
        }
      },
    };
  },
};
