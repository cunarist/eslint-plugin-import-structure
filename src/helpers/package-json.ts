/**
 * Finds and reads the nearest `package.json`, which both the `imports` and
 * the `exports` reader start from.
 */

import { readFileSync, statSync } from "node:fs";

import { normalizePath, parentDir } from "./paths.ts";

/** The config file searched for in every directory up from a file. */
const CONFIG_NAME = "package.json";

/** A `package.json` on disk, not read yet. */
export interface PackageFile {
  /** Normalized absolute path of the file. */
  path: string;
  /** Normalized absolute directory containing it. */
  dir: string;
  /** Its modification time, which tells a cache when to read it again. */
  mtimeMs: number;
}

/** The modification time of a file, or `null` when it does not exist. */
export function modifiedAt(path: string): number | null {
  try {
    const stats = statSync(path, { throwIfNoEntry: false });
    return stats?.isFile() === true ? stats.mtimeMs : null;
  } catch {
    return null;
  }
}

/**
 * Walks up from a file to the nearest `package.json`, where Node.js stops
 * too. Returns `null` when none exists up the tree.
 */
export function findPackageFile(fromFile: string): PackageFile | null {
  let dir = parentDir(normalizePath(fromFile));
  for (;;) {
    const path = `${dir}/${CONFIG_NAME}`;
    const mtimeMs = modifiedAt(path);
    if (mtimeMs !== null) {
      return { path, dir, mtimeMs };
    }
    const parent = parentDir(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

/**
 * One field of a `package.json`. `undefined` when the file is unreadable, is
 * not a JSON object, or lacks the field.
 */
export function readPackageField(path: string, field: string): unknown {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
  return typeof parsed === "object" && parsed !== null ? Reflect.get(parsed, field) : undefined;
}
