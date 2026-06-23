// TAT / SLA policy — single source of truth (mirrors the VA & PT closure-timeline SOP).
// Shared shape with the frontend so server-computed findings render unchanged.

const TAT_MATRIX = {
  public_app: {
    label: "PT / Code Review · Public App / API",
    withCC: { Critical: 60, High: 60, Medium: 120, Low: 180, Info: null },
    noCC:   { Critical: 30, High: 30, Medium: 60,  Low: 90,  Info: null },
  },
  private_app: {
    label: "PT / Code Review · Private / IP-whitelisted App / API",
    withCC: { Critical: 90, High: 90, Medium: 180, Low: 240, Info: null },
    noCC:   { Critical: 45, High: 45, Medium: 90,  Low: 120, Info: null },
  },
  va_server: {
    label: "VA · MZ / DMZ / Cloud Servers",
    // SOP marks the "no compensatory control" column NA; base closure timeline applied either way.
    withCC: { Critical: 30, High: 30, Medium: 60, Low: 90, Info: null },
    noCC:   { Critical: 30, High: 30, Medium: 60, Low: 90, Info: null },
    naNoCC: true,
  },
  network: {
    label: "Network VAPT",
    withCC: { Critical: 90, High: 90, Medium: 180, Low: 240, Info: null },
    noCC:   { Critical: 45, High: 45, Medium: 90,  Low: 120, Info: null },
  },
};
// Not covered by the VA/PT SOP — separate internal alert SLA, editable.
const FALLBACK_SLA = { Critical: 15, High: 30, Medium: 45, Low: 90, Info: null };
const CATEGORY_LABEL = {
  public_app: "Public App / API",
  private_app: "Private / IP-whitelisted",
  va_server: "VA — MZ/DMZ/Cloud",
  network: "Network VAPT",
};
const CATEGORY_OPTS = [
  { id: "public_app", name: "Public App / API (PT / Code Review)" },
  { id: "private_app", name: "Private / IP-whitelisted (PT / Code Review)" },
  { id: "va_server", name: "VA — MZ / DMZ / Cloud Servers" },
  { id: "network", name: "Network VAPT" },
];

function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function inferCategory(module, title, env, asset) {
  if (module !== "VAPT" && module !== "Code Review") return null;
  const t = (title || "").toLowerCase(), a = (asset || "").toLowerCase();
  if (module === "Code Review") return env === "DMZ" ? "public_app" : "private_app";
  const net = ["tls", "cipher", "smb", "snmp", "ssh", "certificate", "edge", "heartbleed", "port", "network"];
  if (net.some(h => t.includes(h))) return "network";
  if (a.includes("db") || a.includes("srv") || a.includes("net") || a === "—") return "va_server";
  return env === "DMZ" ? "public_app" : "private_app";
}
function tatFor(category, compControls, severity, module) {
  if (category && TAT_MATRIX[category]) {
    const tbl = TAT_MATRIX[category];
    return {
      days: (compControls ? tbl.withCC : tbl.noCC)[severity],
      policy: tbl.label,
      basis: compControls ? "Compensatory controls in place" : "No compensatory control",
    };
  }
  return { days: FALLBACK_SLA[severity], policy: "Internal alert SLA (not in VA/PT SOP)", basis: (module || "") + " workstream" };
}

const DAY = 86400000;

function cvssFor(sev) {
  return sev === "Critical" ? "9.4" : sev === "High" ? "8.1" : sev === "Medium" ? "5.5" : sev === "Low" ? "2.3" : "—";
}

// Enrich a raw finding (severity, category, compControls, module, discovered, status, ...)
// with TAT days, due date and live SLA state. Same output shape as the frontend.
function decorate(f, now = new Date()) {
  const resolved = ["Closed", "Remediated", "Risk Accepted"].includes(f.status);
  const tat = tatFor(f.category, f.compControls, f.severity, f.module);
  const hasSla = tat.days != null;
  const discovered = new Date(f.discovered);
  const due = hasSla ? new Date(discovered.getTime() + tat.days * DAY) : null;
  const daysToDue = hasSla ? Math.ceil((due.getTime() - now.getTime()) / DAY) : null;
  let sla;
  if (!hasSla) sla = resolved ? "Resolved" : "No SLA";
  else if (resolved) sla = "Resolved";
  else if (daysToDue < 0) sla = "Breached";
  else if (daysToDue <= 7) sla = "At risk";
  else sla = "On track";
  return {
    ...f,
    discovered,
    closedDate: f.closedDate ? new Date(f.closedDate) : null,
    resolved, due, daysToDue, sla,
    tatDays: tat.days, tatPolicy: tat.policy, tatBasis: tat.basis,
    categoryLabel: f.category ? CATEGORY_LABEL[f.category] : "—",
  };
}

module.exports = {
  TAT_MATRIX, FALLBACK_SLA, CATEGORY_LABEL, CATEGORY_OPTS,
  hashStr, inferCategory, tatFor, decorate, cvssFor, DAY,
};
