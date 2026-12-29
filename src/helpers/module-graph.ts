/**
 * Follows specifiers from file to file on disk: which file one names, what a
 * module loads through others, and where an exported name is declared.
 */

import { findExportsConfig, resolveSelfImport } from "./exports.ts";
import { type ModuleExport, NAMESPACE_NAME, readModule } from "./module-record.ts";
import { resolveLocalSpecifier } from "./modules.ts";
import { modifiedAt } from "./package-json.ts";
import { moduleCandidates } from "./paths.ts";

/** A TypeScript source file name, whose declaration file may stand in for it. */
const SOURCE_PATTERN: RegExp = /\.(?<extension>[cm]?ts)$/u;

/**
 * The first file on disk a path may name, in any spelling TypeScript
 * resolves, a folder's `index` file and declaration files included.
 */
function findFile(path: string): string | null {
  const sources = [...moduleCandidates(path), ...moduleCandidates(`${path}/index`)];
  const declarations = sources
    .filter((source) => SOURCE_PATTERN.test(source))
    .map((source) => source.replace(SOURCE_PATTERN, ".d.$<extension>"));
  return [...sources, ...declarations].find((file) => modifiedAt(file) !== null) ?? null;
}

/**
 * The file on disk a specifier names. A package may name itself. Returns
 * `null` for other packages, for files that do not exist, and for a `#` alias
 * that leads through conditions.
 */
export function resolveModule(fromFile: string, specifier: string): string | null {
  const local = resolveLocalSpecifier(fromFile, specifier);
  if (local !== null) {
    return findFile(local);
  }
  const config = findExportsConfig(fromFile);
  const targets = config === null ? [] : resolveSelfImport(config, specifier);
  return targets.map((target) => findFile(target)).find((file) => file !== null) ?? null;
}

/** Whether a search has found its file. */
type FileCheck = (file: string) => boolean;

/**
 * The shortest chain of files, starting with `start`, that loads a file
 * `isWanted` accepts, that file last. Returns `null` when none does, and adds
 * every file it went through to `cleared`, which a later search skips.
 */
export function findLoadChain(
  start: string,
  cleared: Set<string>,
  isWanted: FileCheck,
): string[] | null {
  const seen: Set<string> = new Set([start]);
  const queue: string[][] = cleared.has(start) ? [] : [[start]];
  for (const chain of queue) {
    const file = chain.at(-1) ?? start;
    if (isWanted(file)) {
      return chain;
    }
    for (const { specifier } of readModule(file).loads) {
      // A path already visited as written needs no look at the disk.
      const local = resolveLocalSpecifier(file, specifier);
      const isKnown = local !== null && (seen.has(local) || cleared.has(local));
      const next = isKnown ? null : resolveModule(file, specifier);
      if (next !== null && !seen.has(next) && !cleared.has(next)) {
        seen.add(next);
        queue.push([...chain, next]);
      }
    }
  }
  for (const file of seen) {
    cleared.add(file);
  }
  return null;
}

/** Where an exported name is declared. */
interface Origin {
  /** The declaring file, or the name of another package. */
  module: string;
  /** The name it has there, or `NAMESPACE_NAME` for the whole module. */
  name: string;
}

/** An entity some module exports, the same whatever name re-exports it. */
export interface Entity {
  /** The name a consumer reaches it by, such as `show` or `events.show`. */
  name: string;
  /** Its declaring module with the name it has there. */
  id: string;
}

/** An entity with this name for the consumer, declared at `origin`. */
function entity(name: string, origin: Origin): Entity {
  return { name, id: `${origin.module}#${origin.name}` };
}

/** Follows one name a module exports to its declaration, or `null` without one. */
function findOrigin(file: string, name: string, seen: Set<string>): Origin | null {
  const key = `${file}#${name}`;
  if (seen.has(key)) {
    return null;
  }
  seen.add(key);
  const { exports } = readModule(file);
  const own = exports.find((entry) => entry.name === name);
  if (own !== undefined) {
    return originOf(file, own, seen);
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

/** Where the name one export entry of a file passes on or declares comes from. */
function originOf(file: string, entry: ModuleExport, seen: Set<string>): Origin {
  const { origin: name, source } = entry;
  if (source === null) {
    return { module: file, name };
  }
  const target = resolveModule(file, source);
  if (target === null) {
    // A path to a missing file still names one place, unlike its spelling.
    return { module: resolveLocalSpecifier(file, source) ?? source, name };
  }
  const origin = name === NAMESPACE_NAME ? null : findOrigin(target, name, seen);
  return origin ?? { module: target, name };
}

/** Every name some export entries of a file give, those behind `export *` included. */
function namesOf(file: string, entries: ModuleExport[], seen: Set<string>): string[] {
  return entries.flatMap((entry) => {
    if (entry.name !== null) {
      return [entry.name];
    }
    const target = entry.source === null ? null : resolveModule(file, entry.source);
    if (target === null || seen.has(target)) {
      return [];
    }
    seen.add(target);
    const names = namesOf(target, readModule(target).exports, seen);
    return names.filter((name) => name !== "default");
  });
}

/** Every entity a module exports, each name behind `prefix`. */
function membersOf(module: string, prefix: string): Entity[] {
  const names = new Set(namesOf(module, readModule(module).exports, new Set([module])));
  return [...names].map((name) =>
    entity(prefix + name, findOrigin(module, name, new Set()) ?? { module, name }),
  );
}

/**
 * The entities one of the `exports` entries of a file exposes: one for a
 * name, every name of the other module for `export *` that the file does not
 * export itself, and for a namespace, the module and every name in it. An
 * `export *` from another package gives none, since its names are unknown.
 */
export function entitiesOf(file: string, entry: ModuleExport, exports: ModuleExport[]): Entity[] {
  if (entry.name !== null) {
    const origin = originOf(file, entry, new Set());
    const members =
      origin.name === NAMESPACE_NAME ? membersOf(origin.module, `${entry.name}.`) : [];
    return [entity(entry.name, origin), ...members];
  }
  const target = entry.source === null ? null : resolveModule(file, entry.source);
  if (target === null) {
    return [];
  }
  const own = new Set(["default", ...exports.map(({ name }) => name)]);
  return membersOf(target, "").filter(({ name }) => !own.has(name));
}

/** The first of these files that exposes each entity, by the entity's id. */
export function exposingFiles(files: string[]): Map<string, string> {
  const exposing: Map<string, string> = new Map();
  for (const file of files) {
    const { exports } = readModule(file);
    // A consumer of the file can also import it whole, as a namespace.
    const whole = entity(NAMESPACE_NAME, { module: file, name: NAMESPACE_NAME });
    for (const { id } of [whole, ...exports.flatMap((entry) => entitiesOf(file, entry, exports))]) {
      if (!exposing.has(id)) {
        exposing.set(id, file);
      }
    }
  }
  return exposing;
}
