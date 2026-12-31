import { translateBackend } from "@/lib/backend-text";
import type { T } from "@/lib/i18n";
import type { Device, Issue } from "@/lib/types";

/** A device problem in the UI language. A kind this build does not know keeps the API's English sentence. */
export function issueText(issue: Issue, t: T): string {
  const p = issue.params;
  if (!p) return issue.message;
  if (issue.kind === "ip_mismatch") return t("common.issue.ip_mismatch", p);
  if (issue.kind === "ip_conflict") return t("common.issue.ip_conflict", p);
  if (issue.kind === "risk") {
    const port = p.service ? `${p.port} (${p.service})` : p.port;
    const text = t(p.level === "high" ? "common.issue.risk.high" : "common.issue.risk.warning", { port });
    return p.reason ? `${text}: ${riskReason(p.reason, t)}` : text;
  }
  return issue.message;
}

/** Reasons come from backend/app/intel/risk.py; an unknown one is shown as it is. */
export function riskReason(reason: string, t: T): string {
  return translateBackend(reason, t);
}

export function issueSummary(device: Pick<Device, "issues">, t: T): string {
  return device.issues.map((issue) => issueText(issue, t)).join(" · ");
}
