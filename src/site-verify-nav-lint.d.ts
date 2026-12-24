import type { LintIssue } from './shared/types.d.ts';

export declare function lintSiteVerifyNavSource(
  source: string,
  filePath: string,
): LintIssue[];