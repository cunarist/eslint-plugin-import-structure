import type { TSESTree } from "@typescript-eslint/types";

import {
  docsUrl,
  type ExplicitRule,
  exportPathsOf,
  type ExportsConfig,
  findExportsConfig,
  findLoadChain,
  importPath,
  normalizePath,
  parseModule,
  resolveModule,
  ROOT_PATH,
  spanLocation,
} from "#helpers";

/** The path a file has besides the package root, or `null` without one. */
function ownSubpath(config: ExportsConfig, file: string): string | null {
  return exportPathsOf(config, file).find((path) => path !== ROOT_PATH) ?? null;
}

/** A file as messages name it, relative to its package. */
function shortName(config: ExportsConfig, file: string): string {
  return file.slice(config.configDir.length + 1);
}

/**
 * `no-root-subpath-import` - keeps the package root free of every module that
 * `package.json` `exports` gives a path of its own, whether the root imports
 * it directly or loads it through other files. Reports at the import in the
 * root that starts the chain.
 */
export const noRootSubpathImportRule: ExplicitRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow the package root from loading a module that has its own path in `package.json` `exports`",
      url: docsUrl("no-root-subpath-import"),
    },
    schema: [],
    messages: {
      direct: "The package root must not import '{{path}}', which has its own export path.",
      transitive:
        "The package root must not load '{{path}}', which has its own export path, through {{chain}}.",
    },
  },
  create(context) {
    return {
      Program(node: TSESTree.Program): void {
        const file = normalizePath(context.filename);
        const config = findExportsConfig(file);
        if (config === null || !exportPathsOf(config, file).includes(ROOT_PATH)) {
          return;
        }
        for (const { specifier, span } of parseModule(file, context.sourceCode.text).loads) {
          const start = resolveModule(file, specifier);
          const chain =
            start === null
              ? null
              : findLoadChain(start, file, (loaded) => ownSubpath(config, loaded) !== null);
          const target = chain?.at(-1);
          if (chain === null || target === undefined) {
            continue;
          }
          const through = chain.slice(0, -1).map((step) => `'${shortName(config, step)}'`);
          const path = importPath(config, ownSubpath(config, target) ?? ROOT_PATH);
          context.report({
            node,
            loc: spanLocation(context.sourceCode, span),
            messageId: through.length === 0 ? "direct" : "transitive",
            data: { path, chain: through.join(" and ") },
          });
        }
      },
    };
  },
};
