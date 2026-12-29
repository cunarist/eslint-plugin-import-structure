/**
 * Follows specifiers from file to file on disk: which file one names, what a
 * module loads through others, and where an exported name is declared.
 */

import { findExportsConfig, resolveSelfImport } from "./exports.ts";
import { type ModuleExport, NAMESPACE_NAME, readModule } from "./module-record.ts";
import { resolveLocalSpecifier } from "./modules.ts";
import { modifiedAt } from "./package-json.ts";
import { moduleCandidates } from "./paths.ts";

/**
 * The file on disk a specifier names, in any spelling TypeScript resolves,
 * a folder's `index` file included. A package may name itself. Returns `null`
 * for other packages, for files that do not exist, and for a `#` alias that
 * leads through conditions.
 */
export function resolveModule(fromFile: string, specifier: string): string | null {
  const config = findExportsConfig(fromFile);
  const local = resolveLocalSpecifier(fromFile, specifier);
  const named = local === null && config !== null ? resolveSelfImport(config, specifier) : [local];
  for (const path of named) {
    if (path === null) {
      continue;
    }
    const candidates = [...moduleCandidates(path), ...moduleCandidates(`${path}/index`)];
    const found = candidates.find((candidate) => modifiedAt(candidate) !== null);
    if (found !== undefined) {
      return found;
    }
  }
  return null;
}

/** Whether a search has found its file. */
type FileCheck = (file: string) => boolean;

/**
 * The shortest chain of files, starting with `start`, that loads a file
 * `isWanted` accepts, that file last. Returns `null` when none does. Never
 * goes through `skipped`, the file the search is for.
 */
export function findLoadChain(
  start: string,
  skipped: string,
  isWanted: FileCheck,
): string[] | null {
  const seen: Set<string> = new Set([skipped, start]);
  const queue: string[][] = start === skipped ? [] : [[start]];
  for (const chain of queue) {
    const file = chain.at(-1) ?? start;
    if (isWanted(file)) {
      return chain;
    }
    for (const { specifier } of readModule(file).loads) {
      const next = resolveModule(file, specifier);
      if (next !== null && !seen.has(next)) {
        seen.add(next);
        queue.push([...chain, next]);
      }
    }
  }
  return null;
}

/** An entity some module declares, the same whatever name re-exports it. */
export interface Entity {
  /** The name it is exported under. */
  name: string;
  /** The declaring file, or package, with the name it has there. */
  id: string;
}

/** Follows one name a module exports to its declaration, or `null` without one. */
function findOrigin(file: string, name: string, seen: Set<string>): string | null {
  const key = `${file}#${name}`;
  if (seen.has(key)) {
    return null;
  }
  seen.add(key);
  const { exports } = readModule(file);
  const own = exports.find((entry) => entry.name === name);
  if (own !== undefined) {
    return originOf(file, own, own.origin, seen);
  }
  // As in JavaScript, `export *` never passes on the default export.
  const stars = name === "default" ? [] : exports.filter((entry) => entry.name === null);
  for (const star of stars) {
    const target = star.source === null ? null : resolveModule(file, star.source);
    const found = target === null ? null : findOrigin(target, name, seen);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/** Where `name`, which `entry` of a file passes on or declares, comes from. */
function originOf(file: string, entry: ModuleExport, name: string, seen: Set<string>): string {
  if (entry.source === null) {
    return `${file}#${name}`;
  }
  const target = resolveModule(file, entry.source);
  if (target === null) {
    return `${entry.source}#${name}`;
  }
  const origin = name === NAMESPACE_NAME ? null : findOrigin(target, name, seen);
  return origin ?? `${target}#${name}`;
}

/** Every name a module exports, those behind `export *` included. */
function exportedNames(file: string, seen: Set<string>): string[] {
  if (seen.has(file)) {
    return [];
  }
  seen.add(file);
  return readModule(file).exports.flatMap((entry) => {
    if (entry.name !== null) {
      return [entry.name];
    }
    const target = entry.source === null ? null : resolveModule(file, entry.source);
    return target === null ? [] : exportedNames(target, seen).filter((name) => name !== "default");
  });
}

/**
 * The entities one export entry of a file exposes: one for a name, and every
 * name of the other module for `export *`. An `export *` from another package
 * gives none, since its names are unknown here.
 */
export function entitiesOf(file: string, entry: ModuleExport): Entity[] {
  if (entry.name !== null) {
    return [{ name: entry.name, id: originOf(file, entry, entry.origin, new Set()) }];
  }
  const target = entry.source === null ? null : resolveModule(file, entry.source);
  if (target === null) {
    return [];
  }
  return exportedNames(target, new Set())
    .filter((name) => name !== "default")
    .map((name) => ({ name, id: findOrigin(target, name, new Set()) ?? `${target}#${name}` }));
}

/** The first of these files that exposes each entity, by the entity's id. */
export function exposingFiles(files: string[]): Map<string, string> {
  const paths: Map<string, string> = new Map();
  for (const file of files) {
    for (const { id } of readModule(file).exports.flatMap((entry) => entitiesOf(file, entry))) {
      if (!paths.has(id)) {
        paths.set(id, file);
      }
    }
  }
  return paths;
}
