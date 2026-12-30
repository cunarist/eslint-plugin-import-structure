/**
 * Reads the `exports` field of the nearest `package.json`: which files the
 * package gives a path of their own, and which paths reach a file. Follows
 * Node.js: an exact key wins over every pattern, the most specific pattern
 * wins over the others, and a `null` target closes a path.
 */

import { readdirSync } from "node:fs";

import { comparePatterns, matchesPattern, type PatternKey } from "./imports.ts";
import { findPackageFile, modifiedAt, type PackageFile, readPackageField } from "./package-json.ts";
import { isInsideDir, normalizePath, parentDir, resolveFrom } from "./paths.ts";

/** The `exports` key of the package root. */
export const ROOT_PATH = ".";

/** An `exports` key with one `*`, such as `./components/*`. */
interface ExportPattern extends PatternKey {
  /** Absolute targets with their `*` kept, one per condition. Empty when closed. */
  targets: string[];
}

/** The `exports` map of a `package.json`. */
export interface ExportsConfig {
  /** Normalized absolute directory containing the config file. */
  configDir: string;
  /** The package's own name, or `null` when it has none. */
  name: string | null;
  /** Exact keys with their absolute targets, one per condition. Empty when closed. */
  exact: Map<string, string[]>;
  /** Patterns in the order Node.js tries them. */
  patterns: ExportPattern[];
  /** The paths found so far for each file, which this map alone decides. */
  pathsByFile: Map<string, string[]>;
}

/** A parsed `exports` map, and the modification time it was read at. */
interface CachedExports {
  mtimeMs: number;
  config: ExportsConfig | null;
}

/** Parsed configs keyed by file path, reused while the file is unchanged. */
const exportsCache: Map<string, CachedExports> = new Map();

/** The `exports` map of the nearest `package.json`, or `null` without one. */
export function findExportsConfig(fromFile: string): ExportsConfig | null {
  const file = findPackageFile(fromFile);
  if (file === null) {
    return null;
  }
  const cached = exportsCache.get(file.path);
  if (cached?.mtimeMs === file.mtimeMs) {
    return cached.config;
  }
  const config = readExports(file);
  exportsCache.set(file.path, { mtimeMs: file.mtimeMs, config });
  return config;
}

/** Whether Node.js accepts a string as a target inside the package. */
function isLocalTarget(value: string): boolean {
  const [start, ...segments] = value.split("/");
  return (
    start === "." && !segments.some((segment) => [".", "..", "node_modules"].includes(segment))
  );
}

/**
 * Every file an `exports` value can lead to, one per condition. As in
 * Node.js, nothing after a `default` condition counts, nor anything in a list
 * after its first plain path.
 */
function localTargets(configDir: string, value: unknown): string[] {
  if (typeof value === "string") {
    return isLocalTarget(value) ? [resolveFrom(configDir, value)] : [];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const isList = Array.isArray(value);
  const targets: string[] = [];
  for (const [key, nested] of Object.entries(value)) {
    const found = localTargets(configDir, nested);
    targets.push(...found);
    if (isList ? typeof nested === "string" && found.length > 0 : key === "default") {
      break;
    }
  }
  return targets;
}

/**
 * The `exports` field as subpath keys with their values. A string, a list, or
 * a conditions object on its own is the root, as in Node.js.
 */
function subpathEntries(field: unknown): [string, unknown][] {
  if (field === undefined || field === null) {
    return [];
  }
  if (typeof field !== "object" || Array.isArray(field)) {
    return [[ROOT_PATH, field]];
  }
  const entries: [string, unknown][] = Object.entries(field);
  return entries.some(([key]) => key.startsWith(".")) ? entries : [[ROOT_PATH, field]];
}

/** Parses the `exports` map of one `package.json`, or `null` without one. */
function readExports(file: PackageFile): ExportsConfig | null {
  const entries = subpathEntries(readPackageField(file.path, "exports"));
  if (entries.length === 0) {
    return null;
  }
  const name = readPackageField(file.path, "name");
  const config: ExportsConfig = {
    configDir: file.dir,
    name: typeof name === "string" ? name : null,
    exact: new Map(),
    patterns: [],
    pathsByFile: new Map(),
  };
  for (const [specifier, value] of entries) {
    const targets = [...new Set(localTargets(file.dir, value))];
    const star = specifier.indexOf("*");
    if (star === -1) {
      config.exact.set(specifier, targets);
    } else if (star === specifier.lastIndexOf("*")) {
      const prefix = specifier.slice(0, star);
      config.patterns.push({ specifier, prefix, suffix: specifier.slice(star + 1), targets });
    }
  }
  config.patterns.sort(comparePatterns);
  return config;
}

/** The files an `exports` path such as `./events/show` leads to, one per condition. */
export function resolveExportPath(config: ExportsConfig, path: string): string[] {
  const exact = config.exact.get(path);
  if (exact !== undefined) {
    return exact;
  }
  // Node.js needs at least one character in place of the `*`.
  const pattern = config.patterns.find(
    (candidate) => path.length >= candidate.specifier.length && matchesPattern(candidate, path),
  );
  if (pattern === undefined) {
    return [];
  }
  const matched = path.slice(pattern.prefix.length, path.length - pattern.suffix.length);
  return pattern.targets.map((target) => target.replaceAll("*", matched));
}

/**
 * What the `*` of a target stands for in a file's path, or `null` when the
 * target does not lead to the file. Every `*` stands for the same text.
 */
function starOf(target: string, file: string): string | null {
  const parts = target.split("*");
  const stars = parts.length - 1;
  const length = (file.length - (target.length - stars)) / stars;
  if (stars === 0 || length <= 0 || !Number.isInteger(length)) {
    return null;
  }
  const start = parts[0]?.length ?? 0;
  const matched = file.slice(start, start + length);
  return parts.join(matched) === file ? matched : null;
}

/**
 * Every `exports` path that leads to a file, such as `.` and `./casing`. The
 * `package.json` itself has none, since its key is there for tools.
 */
export function exportPathsOf(config: ExportsConfig, filePath: string): string[] {
  const file = normalizePath(filePath);
  const known = config.pathsByFile.get(file);
  if (known !== undefined) {
    return known;
  }
  const paths = file === `${config.configDir}/package.json` ? [] : findPaths(config, file);
  config.pathsByFile.set(file, paths);
  return paths;
}

/** Looks up every `exports` path that leads to a file. */
function findPaths(config: ExportsConfig, file: string): string[] {
  const paths: string[] = [];
  for (const [path, targets] of config.exact) {
    if (targets.includes(file)) {
      paths.push(path);
    }
  }
  for (const pattern of config.patterns) {
    for (const target of pattern.targets) {
      // Without a `*` of its own, the target is behind every path of the pattern.
      if (target === file) {
        paths.push(pattern.specifier);
        continue;
      }
      const matched = starOf(target, file);
      const path = matched === null ? null : pattern.prefix + matched + pattern.suffix;
      // An exact key or a more specific pattern may send this path elsewhere.
      if (path !== null && resolveExportPath(config, path).includes(file)) {
        paths.push(path);
      }
    }
  }
  return [...new Set(paths)];
}

/** Every file below a directory, without the packages installed in it. */
function filesBelow(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        return entry.name === "node_modules" ? [] : filesBelow(path);
      }
      return [path];
    });
  } catch {
    return [];
  }
}

/** The folder a target with a `*` points into, or `null` for one file. */
function wildcardDir(target: string): string | null {
  const star = target.indexOf("*");
  return star === -1 ? null : parentDir(target.slice(0, star + 1));
}

/** The first `*` pattern that points right into a folder, or `null` without one. */
export function wildcardPathInto(config: ExportsConfig, dir: string): string | null {
  const into = config.patterns.find(({ targets }) =>
    targets.some((target) => wildcardDir(target) === dir),
  );
  return into?.specifier ?? null;
}

/** Every file on disk that some `exports` path leads to. */
export function exportedFiles(config: ExportsConfig): string[] {
  const files: Set<string> = new Set();
  const patternTargets = config.patterns.flatMap((pattern) => pattern.targets);
  for (const target of [...[...config.exact.values()].flat(), ...patternTargets]) {
    if (!target.includes("*") && modifiedAt(target) !== null) {
      files.add(target);
    }
  }
  const dirs: Set<string> = new Set(patternTargets.flatMap((target) => wildcardDir(target) ?? []));
  for (const dir of dirs) {
    // A directory inside another one is listed with it.
    if ([...dirs].some((outer) => isInsideDir(dir, outer))) {
      continue;
    }
    for (const file of filesBelow(dir)) {
      if (exportPathsOf(config, file).length > 0) {
        files.add(file);
      }
    }
  }
  return [...files];
}

/**
 * An `exports` path that leads to a file but is none of `ownPaths`, or `null`
 * without one. Files behind the conditions of one key share its path.
 */
export function separatePath(
  config: ExportsConfig,
  file: string,
  ownPaths: string[],
): string | null {
  return exportPathsOf(config, file).find((path) => !ownPaths.includes(path)) ?? null;
}

/** An `exports` path as a consumer writes it, such as `my-package/casing`. */
export function importPath(config: ExportsConfig, path: string): string {
  return config.name === null ? path : config.name + path.slice(ROOT_PATH.length);
}

/**
 * The files a specifier that names this package itself leads to, such as
 * `my-package/casing` inside `my-package`. Empty for any other specifier.
 */
export function resolveSelfImport(config: ExportsConfig, specifier: string): string[] {
  const { name } = config;
  return name !== null && (specifier === name || specifier.startsWith(`${name}/`))
    ? resolveExportPath(config, ROOT_PATH + specifier.slice(name.length))
    : [];
}
