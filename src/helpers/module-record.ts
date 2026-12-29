/**
 * What a module imports and exports, read with `oxc-parser`. The rules that
 * follow a module into other files need this, since a linter hands a rule only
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

/** A module that loads with the file, found at the specifier's `span`. */
export interface ModuleLoad {
  specifier: string;
  span: TextSpan;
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

/** The imports and exports of one module. */
export interface ModuleRecord {
  /** What loads with the module. Type-only and dynamic imports do not, nor does a `.d.ts` file. */
  loads: ModuleLoad[];
  exports: ModuleExport[];
}

/** A module record, and the modification time it was read at. */
interface CachedRecord {
  mtimeMs: number;
  record: ModuleRecord;
}

/** Records keyed by file path, reused while the file is unchanged. */
const recordCache: Map<string, CachedRecord> = new Map();

/** The extensions of the files that hold modules. */
const SCRIPT_PATTERN: RegExp = /\.[cm]?[jt]sx?$/u;

/** The declaration files, which describe a module and load nothing themselves. */
const DECLARATION_PATTERN: RegExp = /\.d\.[cm]?ts$/u;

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

/** The modules a file loads, each once, at the first statement that names it. */
function moduleLoads(imports: StaticImport[], exports: StaticExportEntry[]): ModuleLoad[] {
  const loads: Map<string, ModuleLoad> = new Map();
  for (const { entries, moduleRequest } of imports) {
    const isTypeOnly = entries.length > 0 && entries.every((entry) => entry.isType);
    if (!isTypeOnly && !loads.has(moduleRequest.value)) {
      loads.set(moduleRequest.value, { specifier: moduleRequest.value, span: moduleRequest });
    }
  }
  for (const { isType, moduleRequest } of exports) {
    if (!isType && moduleRequest !== null && !loads.has(moduleRequest.value)) {
      loads.set(moduleRequest.value, { specifier: moduleRequest.value, span: moduleRequest });
    }
  }
  return [...loads.values()];
}

/** Reads the imports and exports out of a module's source text. */
export function parseModule(filename: string, code: string): ModuleRecord {
  if (!SCRIPT_PATTERN.test(filename)) {
    return { loads: [], exports: [] };
  }
  const { staticExports, staticImports } = parseSync(filename, code).module;
  const entries = staticExports.flatMap((statement) => statement.entries);
  return {
    loads: DECLARATION_PATTERN.test(filename) ? [] : moduleLoads(staticImports, entries),
    exports: entries.map((entry) => moduleExport(entry, staticImports)),
  };
}

/** The imports and exports of a file on disk, none when it cannot be read. */
export function readModule(path: string): ModuleRecord {
  const mtimeMs = modifiedAt(path);
  if (mtimeMs === null) {
    return { loads: [], exports: [] };
  }
  const cached = recordCache.get(path);
  if (cached?.mtimeMs === mtimeMs) {
    return cached.record;
  }
  const record = parseModule(path, readFileSync(path, "utf8"));
  recordCache.set(path, { mtimeMs, record });
  return record;
}
