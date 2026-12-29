import type {
  LanguageOptions,
  RuleDefinition,
  RuleDefinitionTypeOptions,
  RuleVisitor,
  TextSourceCode,
} from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

/** Reads the text of a node, or of the whole file when no node is given. */
export type GetText = (node?: TSESTree.Node) => string;

/** Lists every comment in the file. */
export type GetAllComments = () => TSESTree.Comment[];

/** Finds the line and column of an offset in the file. */
export type GetLocFromIndex = (index: number) => TSESTree.Position;

/**
 * The source code both hosts hand a rule: its text, plus the node text and
 * comment lookups ESLint and Oxlint each implement on it.
 */
export interface ExplicitSourceCode extends TextSourceCode {
  getText: GetText;
  getAllComments: GetAllComments;
  getLocFromIndex: GetLocFromIndex;
}

/**
 * The type parameters of every rule in this package: ESLint's defaults, except
 * that a report points at a TypeScript-ESTree node.
 *
 * `Visitor` stays ESLint's loose `RuleVisitor`, so each visitor annotates its
 * node parameter itself. The type-aware `no-unsafe-*` lint rules in
 * `vite.config.ts` catch a parameter left as `any`.
 */
export interface ExplicitRuleTypes extends RuleDefinitionTypeOptions {
  LangOptions: LanguageOptions;
  Code: ExplicitSourceCode;
  RuleOptions: never[];
  Visitor: RuleVisitor;
  Node: TSESTree.Node;
  MessageIds: string;
  ExtRuleDocs: unknown;
}

/** A rule in this package, in ESLint's standard `create` form. */
export type ExplicitRule = RuleDefinition<ExplicitRuleTypes>;

/** The context a rule in this package receives in `create`. */
export type ExplicitContext = Parameters<ExplicitRule["create"]>[0];
