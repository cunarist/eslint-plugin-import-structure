/**
 * Types shared by the `project` plugin's rules in `project-lint-*.ts`.
 *
 * @module
 */

import type { Position, RuleDefinition } from "@eslint/core";

import type { ExplicitRuleTypes, ExplicitSourceCode, GetAllComments } from "#helpers";

/** Maps an index in the source text to its position. */
export type GetLocFromIndex = (index: number) => Position;

/**
 * The published rules' source code, plus the comment list and the index to
 * position lookup both hosts provide.
 */
export interface ProjectSourceCode extends ExplicitSourceCode {
  getAllComments: GetAllComments;
  getLocFromIndex: GetLocFromIndex;
}

/** The published rules' type parameters, with comments readable. */
export interface ProjectRuleTypes extends ExplicitRuleTypes {
  Code: ProjectSourceCode;
}

/** A repo-local rule, in ESLint's standard `create` form. */
export type ProjectRule = RuleDefinition<ProjectRuleTypes>;
