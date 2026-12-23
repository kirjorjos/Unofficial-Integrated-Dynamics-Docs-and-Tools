import { internalBugMessage } from "lib/transformers/parseErrors";

export const GITHUB_ISSUE_NEW_URL =
  "https://github.com/kirjorjos/Unofficial-Integrated-Dynamics-Docs-and-Tools/issues/new";

export const INTERNAL_BUG_ISSUE_TITLE = "Internal Bug Encountered";
export const INTERNAL_BUG_REPORT_HINT = "Click to report on GitHub";

export const isInternalBugMessage = (message: string | undefined): boolean =>
  message === internalBugMessage();

let lastInternalBugDetail: string | undefined;

export const setLastInternalBugDetail = (detail: string | undefined): void => {
  lastInternalBugDetail = detail;
};

export const getLastInternalBugDetail = (): string | undefined =>
  lastInternalBugDetail;

let lastInternalBugStep: number | undefined;

export const setLastInternalBugStep = (step: number | undefined): void => {
  lastInternalBugStep = step;
};

export const getLastInternalBugStep = (): number | undefined =>
  lastInternalBugStep;

export const buildInternalBugIssueBody = (params: {
  reproUrl?: string;
  detail?: string;
  step?: number;
}): string => {
  const detail = params.detail ?? getLastInternalBugDetail();
  const step = params.step ?? getLastInternalBugStep();
  return [
    "### Please don't modify the auto-filled parts, only the extra info section",
    "",
    "### Transformer input",
    "",
    params.reproUrl ?? "(the transformer input could not be captured)",
    "",
    "### Step (automated)",
    "",
    step !== undefined ? String(step) : "unknown",
    "",
    "### What happened",
    "",
    detail ?? "(the internal error(s) could not be captured)",
    "",
    "### Anything else you want to add?",
    "",
    "(optional — add any extra information here)",
  ].join("\n");
};

export const buildInternalBugIssueUrl = (params: {
  reproUrl?: string;
  detail?: string;
  step?: number;
}): string => {
  const url = new URL(GITHUB_ISSUE_NEW_URL);
  url.searchParams.set("title", INTERNAL_BUG_ISSUE_TITLE);
  url.searchParams.set("body", buildInternalBugIssueBody(params));
  return url.toString();
};
