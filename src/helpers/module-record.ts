/**
 * What a module exports, read with `oxc-parser`. The rules that
 * follow an export into other files need this, since a linter hands a rule only
 * the file it is linting, and Oxlint offers rules no parser.
 */

import { readFileSync } from "node:fs";
import { parseSync, type StaticExportEntry, type StaticImport } from "oxc-parser";

import { modifiedAt } from "./package-json.ts";

/** The export and import name that stands for a whole module namespace. */
export const NAMESPACE_NAME = "*";

/** A stretch of source text, in offsets from its start. */
export interface TextSpan {
  start: number;
  end: number;
}

/** One exported name, or every name of another module. */
export interface ModuleExport {
  /** The exported name, or `null` for `export * from`. */
  name: string | null;
  /** The specifier the export comes from, or `null` when declared here. */
  source: string | null;
  /**
   * The name in `source`, or the local name of a declaration here.
   * `NAMESPACE_NAME` for a namespace.
   */
  origin: string;
  span: TextSpan;
}

/** The exports of one module, and the modification time they were read at. */
interface CachedExports {
  mtimeMs: number;
  exports: ModuleExport[];
}

/** Exports keyed by file path, reused while the file is unchanged. */
const exportCache: Map<string, CachedExports> = new Map();

/** The extensions of the files that hold modules. */
const SCRIPT_PATTERN: RegExp = /\.[cm]?[jt]sx?$/u;

/** What an exported or imported name is called, `default` for the default one. */
function nameOf(kind: string, name: string | null | undefined): string {
  return kind === "Default" ? "default" : (name ?? NAMESPACE_NAME);
}

/** One export entry, tied to the import it passes on when it has one. */
function moduleExport(entry: StaticExportEntry, imports: StaticImport[]): ModuleExport {
  const { start, end, exportName, importName, localName, moduleRequest } = entry;
  const span: TextSpan = { start, end };
  const isStar = moduleRequest !== null && exportName.name === null;
  const name = isStar ? null : nameOf(exportName.kind, exportName.name);
  if (moduleRequest !== null) {
    return {
      name,
      source: moduleRequest.value,
      origin: nameOf(importName.kind, importName.name),
      span,
    };
  }
  // The parser follows an import into `export { x }`, but not `export default x`.
  for (const statement of imports) {
    const passed = statement.entries.find((item) => item.localName.value === localName.name);
    if (passed !== undefined) {
      const origin = nameOf(passed.importName.kind, passed.importName.name);
      return { name, source: statement.moduleRequest.value, origin, span };
    }
  }
  return { name, source: null, origin: localName.name ?? "default", span };
}

/** Reads the exports out of a module's source text. */
export function parseExports(filename: string, code: string): ModuleExport[] {
  if (!SCRIPT_PATTERN.test(filename)) {
    return [];
  }
  const { staticExports, staticImports } = parseSync(filename, code).module;
  return staticExports.flatMap(({ entries }) =>
    entries.map((entry) => moduleExport(entry, staticImports)),
  );
}

/** The exports of a file on disk, none when it cannot be read. */
export function readExports(path: string): ModuleExport[] {
  const mtimeMs = modifiedAt(path);
  if (mtimeMs === null) {
    return [];
  }
  const cached = exportCache.get(path);
  if (cached?.mtimeMs === mtimeMs) {
    return cached.exports;
  }
  const exports = parseExports(path, readFileSync(path, "utf8"));
  exportCache.set(path, { mtimeMs, exports });
  return exports;
}
