import React, { useState, useMemo, useContext, useEffect } from "react";
import { DEMO, api, reviveFinding } from "./api";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, AreaChart, Area, Legend
} from "recharts";
import {
  Shield, LayoutDashboard, Bug, Code2, Database, FileWarning,
  ClipboardCheck, Network, UploadCloud, FileBarChart, Search,
  LogOut, AlertTriangle, Clock, CheckCircle2, X, Lock, Activity,
  ShieldCheck, Sun, Moon, Gauge
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Fonts + dual-theme tokens (injected once)                          */
/* ------------------------------------------------------------------ */
const STYLE = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
.abc-app{
  font-family:'Inter',ui-sans-serif,system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;
  transition:background .2s ease,color .2s ease;
}
.abc-app[data-theme="dark"]{
  --ink:#0A0F1A; --surface:#111A2B; --surface-2:#16223A; --surface-3:#1C2A45;
  --border:#243149; --border-soft:#1B2740;
  --text:#E7ECF5; --dim:#93A1BC; --faint:#5E6E8C;
  --brand:#F2994A; --brand-deep:#E8602C;
  --crit:#F0444C; --high:#FF8A3D; --med:#F4C13D; --low:#3D9BF5; --info:#7C8AA5;
  --ok:#25C685; --violet:#9B8CFF; --track:#0d1626;
  color:var(--text); background:var(--ink);
}
.abc-app[data-theme="light"]{
  --ink:#EEF2F8; --surface:#FFFFFF; --surface-2:#F4F7FB; --surface-3:#E9EEF7;
  --border:#DCE3EE; --border-soft:#E8EDF5;
  --text:#1A2742; --dim:#566480; --faint:#8693AC;
  --brand:#E8730C; --brand-deep:#D85F18;
  --crit:#D63A40; --high:#E0700C; --med:#B58606; --low:#2A7FD0; --info:#6B7894;
  --ok:#12A36A; --violet:#7C6BE0; --track:#E8EDF6;
  color:var(--text); background:var(--ink);
}
.abc-app *{box-sizing:border-box;}
.abc-app .display{font-family:'Space Grotesk',ui-sans-serif,system-ui,sans-serif;letter-spacing:-0.01em;}
.abc-app .mono{font-family:'JetBrains Mono',ui-monospace,monospace;}
.abc-app ::-webkit-scrollbar{width:10px;height:10px;}
.abc-app ::-webkit-scrollbar-thumb{border-radius:8px;border:2px solid var(--ink);}
.abc-app[data-theme="dark"] ::-webkit-scrollbar-thumb{background:#22304a;}
.abc-app[data-theme="light"] ::-webkit-scrollbar-thumb{background:#C7D2E2;}
.abc-app ::-webkit-scrollbar-track{background:transparent;}
.abc-app button{cursor:pointer;font-family:inherit;}
.abc-app :focus-visible{outline:2px solid var(--brand);outline-offset:2px;border-radius:6px;}
.abc-app .nav-item:hover{background:var(--surface-3);}
.abc-app .row:hover{background:var(--surface-2);}
.abc-app .lift{transition:transform .15s ease, border-color .15s ease, background .15s ease;}
.abc-app .lift:hover{transform:translateY(-2px);}
.abc-app[data-theme="dark"] .lift:hover{border-color:#2f4066;}
.abc-app[data-theme="light"] .lift:hover{border-color:#C3CFE0;}
.abc-app .pulse{animation:abcpulse 1.6s ease-in-out infinite;}
@keyframes abcpulse{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes abcspin{to{transform:rotate(360deg)}}
.abc-app .spin{animation:abcspin .9s linear infinite;}
@media (prefers-reduced-motion: reduce){ .abc-app *{animation:none!important;transition:none!important;} }
`;

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const TODAY = new Date(2026, 5, 18);
const DAY = 86400000;
// ── TAT / SLA policy (from the VA & PT closure-timeline SOP) ────────
// Remediation TAT in days, by assessment category → compensatory controls → severity.
// null = NA (no fixed timeline). Info is NA in every category.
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

const SEV_COLOR = { Critical: "#F0444C", High: "#FF8A3D", Medium: "#F4C13D", Low: "#3D9BF5", Info: "#7C8AA5" };
const SLA_COLOR = { Breached: "#F0444C", "At risk": "#FF8A3D", "On track": "#3D9BF5", Resolved: "#25C685", "No SLA": "#7C8AA5" };
const ENV_COLOR = { DMZ: "#FF8A3D", MZ: "#F4C13D", Internal: "#3D9BF5", Cloud: "#9B8CFF" };
const SEV_ORDER = ["Critical", "High", "Medium", "Low", "Info"];
const BRAND_HEX = "#F2994A";

function exportCsv(findings) {
  const header = ["ID", "Title", "Severity", "Application", "Module", "Status", "Owner", "Discovered", "Due", "Days To Due", "SLA"];
  const rows = findings.map(f => [
    f.id, f.title, f.severity, f.app, f.module, f.status, f.owner,
    f.discovered ? f.discovered.toISOString().slice(0, 10) : "",
    f.due ? f.due.toISOString().slice(0, 10) : "NA",
    f.daysToDue !== null ? f.daysToDue : "NA",
    f.sla
  ]);
  const csv = [header, ...rows].map(row => row.map(cell => {
    const s = String(cell);
    return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `findings-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const MODULES = [
  { key: "Overview", label: "Overview", icon: LayoutDashboard },
  { key: "VAPT", label: "VA / PT", icon: Bug },
  { key: "Code Review", label: "Code Review", icon: Code2 },
  { key: "DAM", label: "DAM Alerts", icon: Database },
  { key: "DLP", label: "DLP Alerts", icon: FileWarning },
  { key: "GRC", label: "GRC", icon: ClipboardCheck },
  { key: "TPRM", label: "TPRM", icon: Network },
  { key: "Ingest", label: "Ingest Reports", icon: UploadCloud },
  { key: "Reports", label: "Stakeholder Reports", icon: FileBarChart },
  { key: "TAT", label: "TAT Policy", icon: Gauge },
];

const APPS = [
  "Customer Portal", "Mobile Banking", "Loan Origination System",
  "Wealth Management Platform", "Insurance Claims Portal", "Payment Gateway",
  "Partner API Gateway", "Internal CRM", "Treasury System", "HRMS",
];

/* ------------------------------------------------------------------ */
/*  Theme helpers + context                                            */
/* ------------------------------------------------------------------ */
function chartColors(light) {
  return light
    ? { axis: "#8693AC", axisStrong: "#566480", grid: "#E6EBF3", tipBg: "#FFFFFF", tipBorder: "#DCE3EE", tipText: "#1A2742", cursor: "#EEF2F8" }
    : { axis: "#5E6E8C", axisStrong: "#93A1BC", grid: "#1b2740", tipBg: "#0d1626", tipBorder: "#243149", tipText: "#E7ECF5", cursor: "#16223a" };
}
function darken(hex, amt = 0.3) {
  if (typeof hex !== "string" || hex[0] !== "#" || hex.length < 7) return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.round(r * (1 - amt)); g = Math.round(g * (1 - amt)); b = Math.round(b * (1 - amt));
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
const ThemeCtx = React.createContext({ light: false, c: chartColors(false) });

/* ------------------------------------------------------------------ */
/*  Seed dataset (generic sources, generic app names)                  */
/*  [title, module, source, severity, app, env, asset, owner, daysAgo, status, closedDaysAgo?] */
/* ------------------------------------------------------------------ */
const SEED = [
  ["SQL injection in statement search", "VAPT", "VA/PT Scan", "Critical", "Customer Portal", "DMZ", "dmz-web-03", "R. Sharma", 9, "In Progress"],
  ["Outdated TLS 1.0 enabled on edge", "VAPT", "VA/PT Scan", "High", "Payment Gateway", "DMZ", "dmz-web-01", "A. Iyer", 22, "Open"],
  ["Web framework RCE (deserialization)", "VAPT", "VA/PT Scan", "Critical", "Partner API Gateway", "DMZ", "dmz-web-05", "Unassigned", 4, "Open"],
  ["Weak cipher suites negotiated", "VAPT", "VA/PT Scan", "Medium", "Mobile Banking", "DMZ", "dmz-web-02", "P. Nair", 31, "Open"],
  ["Default credentials on jump host", "VAPT", "Manual PT", "Critical", "Treasury System", "MZ", "mz-app-07", "S. Khan", 12, "In Progress"],
  ["Directory listing exposed", "VAPT", "VA/PT Scan", "Low", "Internal CRM", "Internal", "int-app-04", "M. Rao", 48, "Open"],
  ["Missing security headers (HSTS/CSP)", "VAPT", "VA/PT Scan", "Low", "Insurance Claims Portal", "DMZ", "dmz-web-04", "A. Iyer", 55, "Open"],
  ["Privilege escalation via sudo misconfig", "VAPT", "Manual PT", "High", "Loan Origination System", "MZ", "mz-app-03", "R. Sharma", 18, "In Progress"],
  ["SSRF in document preview service", "VAPT", "Manual PT", "High", "Wealth Management Platform", "Cloud", "cloud-svc-02", "P. Nair", 6, "Open"],
  ["SMBv1 enabled on legacy file server", "VAPT", "VA/PT Scan", "Medium", "HRMS", "Internal", "int-srv-02", "M. Rao", 70, "Remediated", 14],
  ["Expired certificate on API node", "VAPT", "VA/PT Scan", "Medium", "Partner API Gateway", "DMZ", "dmz-web-05", "S. Khan", 40, "Closed", 9],

  ["Hardcoded secret in repo (DB password)", "Code Review", "SAST Scan", "Critical", "Loan Origination System", "Cloud", "cloud-svc-04", "R. Sharma", 11, "Open"],
  ["Reflected XSS in profile update", "Code Review", "SAST Scan", "High", "Customer Portal", "DMZ", "dmz-web-03", "A. Iyer", 27, "In Progress"],
  ["Insecure deserialization in parser", "Code Review", "SAST Scan", "High", "Payment Gateway", "MZ", "mz-app-09", "Unassigned", 5, "Open"],
  ["Weak password hashing (MD5)", "Code Review", "SAST Scan", "High", "Internal CRM", "Internal", "int-app-04", "P. Nair", 34, "Open"],
  ["Path traversal in file upload", "Code Review", "SAST Scan", "Medium", "Insurance Claims Portal", "DMZ", "dmz-web-04", "M. Rao", 19, "Open"],
  ["Verbose error leaks stack trace", "Code Review", "SAST Scan", "Low", "Mobile Banking", "DMZ", "dmz-web-02", "S. Khan", 60, "Remediated", 21],
  ["Missing input validation on amount field", "Code Review", "Manual Review", "Medium", "Treasury System", "MZ", "mz-app-07", "R. Sharma", 44, "Closed", 12],
  ["CSRF token not validated", "Code Review", "SAST Scan", "Medium", "Wealth Management Platform", "Cloud", "cloud-svc-02", "A. Iyer", 16, "Open"],

  ["Anomalous bulk SELECT on customer PII table", "DAM", "DAM Alert", "Critical", "Customer Portal", "Internal", "int-db-01", "S. Khan", 2, "Open"],
  ["After-hours admin login to core DB", "DAM", "DAM Alert", "High", "Treasury System", "Internal", "int-db-03", "P. Nair", 7, "In Progress"],
  ["Failed privilege grant attempts (x14)", "DAM", "DAM Alert", "Medium", "Loan Origination System", "Internal", "int-db-02", "M. Rao", 13, "Open"],
  ["Direct DB access bypassing app layer", "DAM", "DAM Alert", "High", "Payment Gateway", "Internal", "int-db-05", "Unassigned", 3, "Open"],
  ["Schema change outside change window", "DAM", "DAM Alert", "Medium", "Wealth Management Platform", "Internal", "int-db-04", "A. Iyer", 25, "Open"],
  ["Unusual data export volume", "DAM", "DAM Alert", "Low", "Internal CRM", "Internal", "int-db-06", "R. Sharma", 50, "Closed", 18],

  ["PAN data emailed to personal address", "DLP", "DLP Alert", "Critical", "Customer Portal", "Internal", "int-mail-01", "P. Nair", 1, "Open"],
  ["Sensitive doc uploaded to public cloud", "DLP", "DLP Alert", "High", "Wealth Management Platform", "Cloud", "cloud-svc-06", "S. Khan", 8, "In Progress"],
  ["National ID pattern in outbound chat", "DLP", "DLP Alert", "High", "HRMS", "Internal", "int-ep-22", "Unassigned", 4, "Open"],
  ["Source code copied to USB", "DLP", "DLP Alert", "Medium", "Loan Origination System", "Internal", "int-ep-09", "M. Rao", 20, "Open"],
  ["Customer list printed at branch", "DLP", "DLP Alert", "Low", "Internal CRM", "Internal", "int-ep-15", "A. Iyer", 38, "Open"],
  ["Confidential tag stripped on upload", "DLP", "DLP Alert", "Medium", "Insurance Claims Portal", "Cloud", "cloud-svc-07", "R. Sharma", 46, "Remediated", 10],

  ["ISO 27001 A.12 logging control gap", "GRC", "Assessment", "High", "Treasury System", "Internal", "—", "P. Nair", 28, "In Progress"],
  ["Regulatory cyber-security baseline deviation", "GRC", "Assessment", "High", "Payment Gateway", "DMZ", "—", "S. Khan", 15, "Open"],
  ["Access review overdue (quarterly)", "GRC", "Assessment", "Medium", "HRMS", "Internal", "—", "M. Rao", 33, "Open"],
  ["DR drill evidence not captured", "GRC", "Assessment", "Medium", "Loan Origination System", "MZ", "—", "Unassigned", 21, "Open"],
  ["Policy exception expired, not renewed", "GRC", "Assessment", "Low", "Internal CRM", "Internal", "—", "A. Iyer", 58, "Closed", 6],

  ["Vendor security report expired", "TPRM", "Vendor Assessment", "High", "Payment Gateway", "Cloud", "—", "R. Sharma", 17, "Open"],
  ["Critical vendor pending re-assessment", "TPRM", "Vendor Assessment", "High", "Wealth Management Platform", "Cloud", "—", "P. Nair", 9, "In Progress"],
  ["Sub-processor list not disclosed", "TPRM", "Vendor Assessment", "Medium", "Mobile Banking", "Cloud", "—", "Unassigned", 24, "Open"],
  ["Data residency clause missing in MSA", "TPRM", "Vendor Assessment", "Medium", "Insurance Claims Portal", "Cloud", "—", "S. Khan", 35, "Open"],
  ["Vendor pen-test attestation not received", "TPRM", "Vendor Assessment", "Low", "Partner API Gateway", "Cloud", "—", "M. Rao", 52, "Closed", 8],

  ["Unpatched RCE on public portal node", "VAPT", "VA/PT Scan", "Critical", "Customer Portal", "DMZ", "dmz-web-09", "Unassigned", 120, "Open"],
  ["Internet-exposed admin console", "VAPT", "Manual PT", "High", "Payment Gateway", "DMZ", "dmz-web-10", "A. Iyer", 110, "In Progress"],
  ["Legacy SQL injection not remediated", "Code Review", "SAST Scan", "High", "Internal CRM", "Internal", "int-app-21", "P. Nair", 135, "Open"],
  ["Server missing critical OS patches", "VAPT", "VA/PT Scan", "High", "Treasury System", "MZ", "mz-srv-04", "Unassigned", 55, "Open"],
  ["Unsupported OS on database host", "VAPT", "VA/PT Scan", "Critical", "Loan Origination System", "Internal", "int-srv-07", "M. Rao", 48, "In Progress"],
  ["Weak service account on server", "VAPT", "VA/PT Scan", "Medium", "Wealth Management Platform", "Cloud", "cloud-srv-03", "S. Khan", 80, "Open"],
  ["Privileged DB query flood unresolved", "DAM", "DAM Alert", "Critical", "Treasury System", "Internal", "int-db-08", "Unassigned", 26, "Open"],
  ["Repeated PII exfil attempts", "DLP", "DLP Alert", "High", "Customer Portal", "Internal", "int-ep-40", "P. Nair", 46, "In Progress"],
  ["Overdue regulatory control remediation", "GRC", "Assessment", "High", "Payment Gateway", "DMZ", "—", "S. Khan", 52, "Open"],
  ["Vendor risk acceptance lapsed", "TPRM", "Vendor Assessment", "Medium", "Insurance Claims Portal", "Cloud", "—", "M. Rao", 62, "Open"],
  ["New PII export alert pending triage", "DAM", "DAM Alert", "Critical", "Wealth Management Platform", "Internal", "int-db-09", "Unassigned", 10, "Open"],
  ["DLP incident nearing SLA breach", "DLP", "DLP Alert", "Medium", "HRMS", "Internal", "int-ep-41", "A. Iyer", 40, "Open"],
];

function buildFindings(rows, offset = 0, opts = {}) {
  return rows.map((r, i) => {
    const [t, m, src, sev, app, env, srv, own, d, st, cl] = r;
    const discovered = new Date(TODAY.getTime() - d * DAY);
    const resolved = ["Closed", "Remediated", "Risk Accepted"].includes(st);
    const category = opts.category !== undefined ? opts.category : inferCategory(m, t, env, srv);
    const compControls = opts.compControls !== undefined ? opts.compControls : (hashStr(t + srv) % 100 < 55);
    const tat = tatFor(category, compControls, sev, m);
    const hasSla = tat.days != null;
    const due = hasSla ? new Date(discovered.getTime() + tat.days * DAY) : null;
    const daysToDue = hasSla ? Math.ceil((due.getTime() - TODAY.getTime()) / DAY) : null;
    let sla;
    if (!hasSla) sla = resolved ? "Resolved" : "No SLA";
    else if (resolved) sla = "Resolved";
    else if (daysToDue < 0) sla = "Breached";
    else if (daysToDue <= 7) sla = "At risk";
    else sla = "On track";
    const closedDate = cl != null ? new Date(TODAY.getTime() - cl * DAY) : null;
    return {
      id: "VLN-" + (1000 + offset + i),
      title: t, module: m, source: src, severity: sev, app, env, server: srv,
      owner: own, status: st, resolved, discovered, due, daysToDue, sla, closedDate,
      category, categoryLabel: category ? CATEGORY_LABEL[category] : "—",
      compControls, tatDays: tat.days, tatPolicy: tat.policy, tatBasis: tat.basis,
      cvss: sev === "Critical" ? (9 + Math.random()).toFixed(1).slice(0, 3)
        : sev === "High" ? (7 + Math.random() * 1.9).toFixed(1)
        : sev === "Medium" ? (4 + Math.random() * 2.9).toFixed(1)
        : sev === "Low" ? (1 + Math.random() * 2.9).toFixed(1) : "—",
    };
  });
}

function reapply(f, changes) {
  const next = { ...f, ...changes };
  const resolved = ["Closed", "Remediated", "Risk Accepted"].includes(next.status);
  const tat = tatFor(next.category, next.compControls, next.severity, next.module);
  const hasSla = tat.days != null;
  const discovered = new Date(next.discovered);
  const due = hasSla ? new Date(discovered.getTime() + tat.days * DAY) : null;
  const daysToDue = hasSla ? Math.ceil((due.getTime() - TODAY.getTime()) / DAY) : null;
  let sla;
  if (!hasSla) sla = resolved ? "Resolved" : "No SLA";
  else if (resolved) sla = "Resolved";
  else if (daysToDue < 0) sla = "Breached";
  else if (daysToDue <= 7) sla = "At risk";
  else sla = "On track";
  return { ...next, resolved, due, daysToDue, sla, closedDate: resolved ? (next.closedDate || TODAY) : null };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
function monthIdx(date) { return date.getFullYear() === 2026 ? date.getMonth() : -1; }

/* ------------------------------------------------------------------ */
/*  Generic ingest source types (no vendor names)                     */
/* ------------------------------------------------------------------ */
const SOURCE_TYPES = [
  { id: "vapt", name: "VA / PT Scan", module: "VAPT", hint: "Vulnerability assessment or penetration test export", color: "#3D9BF5" },
  { id: "sast", name: "Code Review (SAST)", module: "Code Review", hint: "Static analysis / source review findings", color: "#9B8CFF" },
  { id: "dam", name: "DAM Alerts", module: "DAM", hint: "Database activity monitoring alerts", color: "#FF8A3D" },
  { id: "dlp", name: "DLP Alerts", module: "DLP", hint: "Data loss prevention incidents", color: "#F0444C" },
  { id: "grc", name: "GRC / Compliance", module: "GRC", hint: "Control gaps and assessment findings", color: "#25C685" },
  { id: "tprm", name: "TPRM / Vendor", module: "TPRM", hint: "Third-party / vendor risk findings", color: "#F2994A" },
];

const SCAN_SAMPLES = {
  vapt: [
    ["Remote code execution in web component", "VAPT", "VA/PT Scan", "Critical", "Partner API Gateway", "DMZ", "dmz-web-05", "Unassigned", 0, "Open"],
    ["End-of-life OS detected on host", "VAPT", "VA/PT Scan", "High", "Internal CRM", "Internal", "int-app-04", "Unassigned", 0, "Open"],
    ["Web server version disclosure", "VAPT", "VA/PT Scan", "Low", "Mobile Banking", "DMZ", "dmz-web-02", "Unassigned", 0, "Open"],
  ],
  sast: [
    ["SQL injection in report builder", "Code Review", "SAST Scan", "Critical", "Wealth Management Platform", "Cloud", "cloud-svc-02", "Unassigned", 0, "Open"],
    ["Open redirect on login callback", "Code Review", "SAST Scan", "Medium", "Customer Portal", "DMZ", "dmz-web-03", "Unassigned", 0, "Open"],
  ],
  dam: [
    ["Mass UPDATE on accounts table", "DAM", "DAM Alert", "Critical", "Treasury System", "Internal", "int-db-03", "Unassigned", 0, "Open"],
    ["Privileged user connecting from new IP", "DAM", "DAM Alert", "Medium", "Payment Gateway", "Internal", "int-db-05", "Unassigned", 0, "Open"],
  ],
  dlp: [
    ["Bulk PII export to webmail", "DLP", "DLP Alert", "Critical", "Customer Portal", "Internal", "int-ep-31", "Unassigned", 0, "Open"],
    ["Encrypted archive to external drive", "DLP", "DLP Alert", "High", "HRMS", "Internal", "int-ep-22", "Unassigned", 0, "Open"],
  ],
  grc: [
    ["Logging & monitoring control gap", "GRC", "Assessment", "High", "Treasury System", "Internal", "—", "Unassigned", 0, "Open"],
    ["Quarterly access review overdue", "GRC", "Assessment", "Medium", "HRMS", "Internal", "—", "Unassigned", 0, "Open"],
  ],
  tprm: [
    ["Vendor security attestation expired", "TPRM", "Vendor Assessment", "High", "Payment Gateway", "Cloud", "—", "Unassigned", 0, "Open"],
    ["Sub-processor disclosure missing", "TPRM", "Vendor Assessment", "Medium", "Mobile Banking", "Cloud", "—", "Unassigned", 0, "Open"],
  ],
};

const ROLES = {
  analyst: { label: "InfoSec Analyst", access: "full", who: "R. Sharma" },
  lead: { label: "InfoSec Lead", access: "full", who: "Priya Nair" },
  stakeholder: { label: "Business Stakeholder", access: "readonly", who: "CISO Office" },
};

/* ================================================================== */
/*  Atoms                                                              */
/* ================================================================== */
function Pill({ color, children, solid }) {
  const { light } = useContext(ThemeCtx);
  const text = solid ? (light ? "#fff" : "#0A0F1A") : (light ? darken(color, 0.32) : color);
  const bg = solid ? color : color + (light ? "1e" : "1f");
  const border = color + (light ? "55" : "44");
  return (
    <span className="mono" style={{
      fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999,
      color: text, background: bg, border: "1px solid " + border, whiteSpace: "nowrap",
    }}>{children}</span>
  );
}

function Sev({ s }) { return <Pill color={SEV_COLOR[s]}>{s}</Pill>; }
function Sla({ s }) {
  const { light } = useContext(ThemeCtx);
  const col = light ? darken(SLA_COLOR[s], 0.26) : SLA_COLOR[s];
  const Icon = s === "Breached" ? AlertTriangle : s === "At risk" ? Clock : s === "Resolved" ? CheckCircle2 : Activity;
  return (
    <span className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color: col }}>
      <Icon size={12} /> {s}
    </span>
  );
}

function Card({ children, style, className }) {
  return (
    <div className={className} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, ...style }}>{children}</div>
  );
}

function SectionTitle({ children, sub }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="display" style={{ fontSize: 13, fontWeight: 600, color: "var(--dim)", textTransform: "uppercase", letterSpacing: ".08em" }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function ThemeToggle({ mode, setMode }) {
  const light = mode === "light";
  return (
    <button onClick={() => setMode(light ? "dark" : "light")} aria-label="Toggle dark or light mode" title={light ? "Switch to dark" : "Switch to light"}
      style={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 9, padding: 8, color: "var(--dim)", display: "grid", placeItems: "center" }}>
      {light ? <Moon size={15} /> : <Sun size={15} />}
    </button>
  );
}

/* ================================================================== */
/*  Login                                                              */
/* ================================================================== */
function Login({ onAuth, mode, setMode }) {
  const [role, setRole] = useState("analyst");
  const [loading, setLoading] = useState(false);
  const go = () => {
    setLoading(true);
    if (!DEMO) { api.login(role); return; }
    setTimeout(() => onAuth(role), 1100);
  };
  return (
    <div style={{ minHeight: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
      background: "radial-gradient(1200px 600px at 70% -10%, var(--surface-2) 0%, transparent 60%), var(--ink)" }}>
      <Card style={{ width: "100%", maxWidth: 420, padding: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "linear-gradient(135deg, var(--brand), var(--brand-deep))" }}>
            <ShieldCheck size={24} color="#0A0F1A" />
          </div>
          <div style={{ flex: 1 }}>
            <div className="display" style={{ fontWeight: 700, fontSize: 16, letterSpacing: ".02em" }}>INFOSEC DASHBOARD</div>
            <div style={{ fontSize: 12, color: "var(--dim)" }}>Information Security Console</div>
          </div>
          <ThemeToggle mode={mode} setMode={setMode} />
        </div>

        <div style={{ fontSize: 12, color: "var(--dim)", marginBottom: 6 }}>Sign in as (demo role)</div>
        <div style={{ display: "grid", gap: 8, marginBottom: 20 }}>
          {Object.entries(ROLES).map(([k, v]) => (
            <button key={k} onClick={() => setRole(k)} style={{
              textAlign: "left", padding: "10px 12px", borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center",
              background: role === k ? "var(--surface-3)" : "var(--surface-2)",
              border: "1px solid " + (role === k ? "var(--brand)" : "var(--border)"), color: "var(--text)",
            }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{v.label}</span>
              <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{v.access === "full" ? "read · write" : "read only"}</span>
            </button>
          ))}
        </div>

        <button onClick={go} disabled={loading} style={{
          width: "100%", padding: "12px 16px", borderRadius: 10, border: "none", fontWeight: 700, fontSize: 14,
          color: "#0A0F1A", background: "linear-gradient(135deg, var(--brand), var(--brand-deep))",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8, opacity: loading ? .8 : 1,
        }}>
          {loading ? <><div className="spin" style={{ width: 16, height: 16, border: "2px solid #0A0F1A55", borderTopColor: "#0A0F1A", borderRadius: "50%" }} /> Authenticating with CyberArk…</>
            : <><Lock size={16} /> Sign in with CyberArk</>}
        </button>
        <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 16, lineHeight: 1.5, display: "flex", gap: 8 }}>
          <Shield size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          Access restricted to authorized InfoSec personnel. Identity and entitlements are federated via CyberArk SSO. All sessions are logged.
        </div>
      </Card>
    </div>
  );
}

/* ================================================================== */
/*  KPI                                                                */
/* ================================================================== */
function Kpi({ label, value, sub, color, icon: Icon }) {
  return (
    <Card className="lift" style={{ padding: 16, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: 3, height: "100%", background: color || "var(--brand)" }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ fontSize: 11.5, color: "var(--dim)", fontWeight: 500 }}>{label}</div>
        {Icon && <Icon size={16} color={color || "var(--dim)"} />}
      </div>
      <div className="display" style={{ fontSize: 30, fontWeight: 700, marginTop: 6, color: "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>{sub}</div>}
    </Card>
  );
}

/* ================================================================== */
/*  Charts                                                             */
/* ================================================================== */
function useTip() {
  const { c } = useContext(ThemeCtx);
  return { background: c.tipBg, border: "1px solid " + c.tipBorder, borderRadius: 10, fontSize: 12, color: c.tipText };
}

function Donut({ data, total }) {
  const { c } = useContext(ThemeCtx);
  const tip = useTip();
  return (
    <div style={{ height: 220, position: "relative" }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          <Tooltip contentStyle={tip} itemStyle={{ color: c.tipText }} />
        </PieChart>
      </ResponsiveContainer>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>
        <div style={{ textAlign: "center" }}>
          <div className="display" style={{ fontSize: 30, fontWeight: 700 }}>{total}</div>
          <div style={{ fontSize: 11, color: "var(--dim)" }}>open findings</div>
        </div>
      </div>
    </div>
  );
}

function ModuleBars({ data }) {
  const { c } = useContext(ThemeCtx);
  const tip = useTip();
  return (
    <div style={{ height: 220 }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid horizontal={false} stroke={c.grid} />
          <XAxis type="number" tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={92} tick={{ fill: c.axisStrong, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tip} cursor={{ fill: c.cursor }} />
          <Bar dataKey="Open" stackId="a" fill="#FF8A3D" />
          <Bar dataKey="Resolved" stackId="a" fill="#25C685" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Trend({ data }) {
  const { c } = useContext(ThemeCtx);
  const tip = useTip();
  return (
    <div style={{ height: 230 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: -10, right: 10 }}>
          <defs>
            <linearGradient id="gOpen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF8A3D" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#FF8A3D" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gClose" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#25C685" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#25C685" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="month" tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tip} />
          <Legend wrapperStyle={{ fontSize: 12, color: c.axisStrong }} />
          <Area type="monotone" dataKey="Discovered" stroke="#FF8A3D" strokeWidth={2} fill="url(#gOpen)" />
          <Area type="monotone" dataKey="Closed" stroke="#25C685" strokeWidth={2} fill="url(#gClose)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function EnvBars({ data }) {
  const { c } = useContext(ThemeCtx);
  const tip = useTip();
  return (
    <div style={{ height: 200 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: -16, right: 8 }}>
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="name" tick={{ fill: c.axisStrong, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tip} cursor={{ fill: c.cursor }} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => <Cell key={i} fill={ENV_COLOR[d.name] || "#3D9BF5"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ================================================================== */
/*  SLA pressure panel (signature element)                            */
/* ================================================================== */
function SlaPressure({ findings, onPick }) {
  const open = findings.filter(f => !f.resolved);
  const breached = open.filter(f => f.sla === "Breached");
  const atrisk = open.filter(f => f.sla === "At risk");
  const queue = [...open].filter(f => f.sla === "Breached" || f.sla === "At risk").sort((a, b) => a.daysToDue - b.daysToDue).slice(0, 7);

  return (
    <Card style={{ padding: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <div className="display" style={{ fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={17} color="var(--brand)" /> SLA Breach Pressure
          </div>
          <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>Time-to-remediate against severity SLA · live</div>
        </div>
        <div style={{ display: "flex", gap: 18 }}>
          <div style={{ textAlign: "right" }}>
            <div className="display" style={{ fontSize: 22, fontWeight: 700, color: "var(--crit)" }}>{breached.length}</div>
            <div style={{ fontSize: 10.5, color: "var(--dim)" }}>breached</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="display" style={{ fontSize: 22, fontWeight: 700, color: "var(--high)" }}>{atrisk.length}</div>
            <div style={{ fontSize: 10.5, color: "var(--dim)" }}>≤ 7 days</div>
          </div>
        </div>
      </div>
      <div style={{ display: "grid", gap: 7 }}>
        {queue.map(f => {
          const over = f.daysToDue < 0;
          const col = over ? "var(--crit)" : "var(--high)";
          const tat = f.tatDays || 1;
          const span = Math.max(4, Math.min(100, ((tat - Math.max(0, f.daysToDue)) / tat) * 100));
          return (
            <button key={f.id} onClick={() => onPick(f)} className="row" style={{
              textAlign: "left", display: "grid", gridTemplateColumns: "1fr auto", gap: 10, padding: "9px 11px",
              borderRadius: 10, border: "1px solid var(--border-soft)", background: "var(--surface-2)", color: "var(--text)",
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.title}</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 5 }}>
                  <Sev s={f.severity} />
                  <span className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{f.app}</span>
                </div>
                <div style={{ height: 3, borderRadius: 3, background: "var(--track)", marginTop: 7, overflow: "hidden" }}>
                  <div style={{ width: span + "%", height: "100%", background: col }} />
                </div>
              </div>
              <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <div className="display" style={{ fontSize: 18, fontWeight: 700, color: col }}>{over ? Math.abs(f.daysToDue) + "d" : f.daysToDue + "d"}</div>
                <div style={{ fontSize: 10, color: "var(--dim)" }}>{over ? "overdue" : "to SLA"}</div>
              </div>
            </button>
          );
        })}
        {queue.length === 0 && <div style={{ fontSize: 12.5, color: "var(--ok)", padding: 8 }}>No findings near breach. Clean board.</div>}
      </div>
    </Card>
  );
}

/* ================================================================== */
/*  Overview                                                           */
/* ================================================================== */
function Overview({ findings, onPick }) {
  const open = findings.filter(f => !f.resolved);
  const sevData = SEV_ORDER.map(s => ({ name: s, value: open.filter(f => f.severity === s).length, color: SEV_COLOR[s] })).filter(d => d.value > 0);
  const moduleData = ["VAPT", "Code Review", "DAM", "DLP", "GRC", "TPRM"].map(m => ({
    name: m === "Code Review" ? "Code Rev" : m,
    Open: findings.filter(f => f.module === m && !f.resolved).length,
    Resolved: findings.filter(f => f.module === m && f.resolved).length,
  }));
  const envData = ["DMZ", "MZ", "Internal", "Cloud"].map(e => ({ name: e, value: open.filter(f => f.env === e).length }));
  const trendData = MONTHS.map((m, i) => ({
    month: m,
    Discovered: findings.filter(f => monthIdx(f.discovered) === i).length,
    Closed: findings.filter(f => f.closedDate && monthIdx(f.closedDate) === i).length,
  }));

  const critOpen = open.filter(f => f.severity === "Critical").length;
  const breached = open.filter(f => f.sla === "Breached").length;
  const closedTotal = findings.filter(f => f.resolved).length;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
        <Kpi label="Total findings" value={findings.length} sub="across all modules" color="#3D9BF5" icon={Activity} />
        <Kpi label="Open" value={open.length} sub={Math.round(open.length / findings.length * 100) + "% of total"} color="#FF8A3D" icon={Bug} />
        <Kpi label="Critical open" value={critOpen} sub="needs attention" color="#F0444C" icon={AlertTriangle} />
        <Kpi label="SLA breached" value={breached} sub="past due date" color="#F0444C" icon={Clock} />
        <Kpi label="Closed / remediated" value={closedTotal} sub="lifetime" color="#25C685" icon={CheckCircle2} />
      </div>

      <div className="ov-grid" style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(0,1.15fr) minmax(0,1fr)" }}>
        <Card style={{ padding: 18 }}>
          <SectionTitle sub="Open vs closed per month, 2026">Remediation throughput</SectionTitle>
          <Trend data={trendData} />
        </Card>
        <SlaPressure findings={findings} onPick={onPick} />
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Card style={{ padding: 18 }}>
          <SectionTitle sub="Open findings by severity">Severity distribution</SectionTitle>
          <Donut data={sevData} total={open.length} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 6, justifyContent: "center" }}>
            {sevData.map(d => (
              <span key={d.name} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--dim)" }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: d.color }} /> {d.name} · {d.value}
              </span>
            ))}
          </div>
        </Card>
        <Card style={{ padding: 18 }}>
          <SectionTitle sub="Open vs resolved per module">Coverage by module</SectionTitle>
          <ModuleBars data={moduleData} />
        </Card>
        <Card style={{ padding: 18 }}>
          <SectionTitle sub="Open findings by network zone">Exposure by environment</SectionTitle>
          <EnvBars data={envData} />
        </Card>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Findings table + filters                                          */
/* ================================================================== */
function Findings({ findings, module, onPick, readonly }) {
  const [q, setQ] = useState("");
  const [sev, setSev] = useState("All");
  const [env, setEnv] = useState("All");
  const [status, setStatus] = useState("All");

  const scoped = module === "Overview" ? findings : findings.filter(f => f.module === module);
  const rows = useMemo(() => scoped.filter(f =>
    (sev === "All" || f.severity === sev) &&
    (env === "All" || f.env === env) &&
    (status === "All" || (status === "Open" ? !f.resolved : f.resolved)) &&
    (q === "" || (f.title + f.app + f.id + f.server + f.owner).toLowerCase().includes(q.toLowerCase()))
  ).sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity) || ((a.daysToDue ?? 9999) - (b.daysToDue ?? 9999))),
    [scoped, sev, env, status, q]);

  const Select = ({ value, set, options, label }) => (
    <select value={value} onChange={e => set(e.target.value)} aria-label={label} style={{
      background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "8px 10px", fontSize: 12.5,
    }}>
      {options.map(o => <option key={o} value={o}>{o === "All" ? label + ": all" : o}</option>)}
    </select>
  );

  return (
    <Card style={{ overflow: "hidden" }}>
      <div style={{ padding: 14, borderBottom: "1px solid var(--border)", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 220px" }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: 10, color: "var(--faint)" }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search title, app, ID, asset, owner…" style={{
            width: "100%", background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "8px 10px 8px 32px", fontSize: 12.5,
          }} />
        </div>
        <Select value={sev} set={setSev} options={["All", ...SEV_ORDER]} label="Severity" />
        <Select value={env} set={setEnv} options={["All", "DMZ", "MZ", "Internal", "Cloud"]} label="Zone" />
        <Select value={status} set={setStatus} options={["All", "Open", "Closed"]} label="Status" />
        <span className="mono" style={{ fontSize: 11.5, color: "var(--faint)", marginLeft: "auto" }}>{rows.length} of {scoped.length}</span>
        {rows.length > 0 && <button onClick={() => exportCsv(rows)} style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--dim)", fontSize: 12, fontWeight: 600, marginLeft: 10, display: "inline-flex", alignItems: "center", gap: 6 }}><FileBarChart size={14} /> Export</button>}
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 880 }}>
          <thead>
            <tr style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: ".06em" }}>
              {["Finding", "Severity", "Source", "Application", "Zone / Asset", "Owner", "SLA", "Status"].map(h => (
                <th key={h} style={{ textAlign: "left", padding: "10px 14px", fontWeight: 600, borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(f => (
              <tr key={f.id} className="row" onClick={() => onPick(f)} style={{ cursor: "pointer", borderBottom: "1px solid var(--border-soft)" }}>
                <td style={{ padding: "11px 14px", maxWidth: 280 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.title}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 2 }}>{f.id} · {f.module}</div>
                </td>
                <td style={{ padding: "11px 14px" }}><Sev s={f.severity} /></td>
                <td style={{ padding: "11px 14px" }}><span className="mono" style={{ fontSize: 11.5, color: "var(--dim)" }}>{f.source}</span></td>
                <td style={{ padding: "11px 14px", fontSize: 12.5, color: "var(--text)" }}>{f.app}</td>
                <td style={{ padding: "11px 14px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Pill color={ENV_COLOR[f.env]}>{f.env}</Pill>
                    <span className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{f.server}</span>
                  </span>
                </td>
                <td style={{ padding: "11px 14px", fontSize: 12, color: f.owner === "Unassigned" ? "var(--high)" : "var(--dim)" }}>{f.owner}</td>
                <td style={{ padding: "11px 14px" }}>
                  <Sla s={f.sla} />
                  {!f.resolved && f.daysToDue != null && <div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 2 }}>{f.daysToDue < 0 ? Math.abs(f.daysToDue) + "d over" : f.daysToDue + "d left"}</div>}
                </td>
                <td style={{ padding: "11px 14px", fontSize: 12, color: "var(--dim)" }}>{f.status}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} style={{ padding: 28, textAlign: "center", color: "var(--faint)", fontSize: 13 }}>No findings match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ================================================================== */
/*  Drawer — detail view                                              */
/* ================================================================== */
function Drawer({ f, onClose, onUpdate, readonly }) {
  const [statusDraft, setStatusDraft] = useState(f ? f.status : "Open");
  const [ownerDraft, setOwnerDraft] = useState(f ? f.owner : "");
  const [saved, setSaved] = useState(false);
  if (!f) return null;
  const fmt = d => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const Field = ({ k, v, mono }) => (
    <div>
      <div style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 3 }}>{k}</div>
      <div className={mono ? "mono" : ""} style={{ fontSize: 13, color: "var(--text)" }}>{v}</div>
    </div>
  );
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "#04070d99", zIndex: 50, display: "flex", justifyContent: "flex-end" }}>
      <div onClick={e => e.stopPropagation()} style={{ width: "min(460px, 100%)", height: "100%", background: "var(--surface)", borderLeft: "1px solid var(--border)", overflowY: "auto", padding: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 18 }}>
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}><Sev s={f.severity} /><Pill color={ENV_COLOR[f.env]}>{f.env}</Pill></div>
            <div className="display" style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>{f.title}</div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 5 }}>{f.id}</div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 9, padding: 7, color: "var(--dim)" }}><X size={16} /></button>
        </div>

        <Card style={{ padding: 14, marginBottom: 14, background: "var(--surface-2)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Sla s={f.sla} />
            <span className="display" style={{ fontSize: 15, fontWeight: 700, color: f.resolved ? "var(--ok)" : f.daysToDue == null ? "var(--info)" : (f.daysToDue < 0 ? "var(--crit)" : "var(--high)") }}>
              {f.resolved ? "Resolved" : f.daysToDue == null ? "No fixed TAT" : (f.daysToDue < 0 ? Math.abs(f.daysToDue) + " days overdue" : f.daysToDue + " days to SLA")}
            </span>
          </div>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)", fontSize: 11.5, color: "var(--dim)", lineHeight: 1.5 }}>
            <div><span style={{ color: "var(--faint)" }}>TAT policy: </span>{f.tatPolicy}</div>
            <div style={{ marginTop: 2 }}><span style={{ color: "var(--faint)" }}>Basis: </span>{f.tatBasis}{f.tatDays != null ? " — " + f.tatDays + " days" : " — NA"}</div>
          </div>
        </Card>

        {!readonly && (
          <Card style={{ padding: 14, marginBottom: 14, background: "var(--surface-2)" }}>
            <div style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8 }}>Update finding</div>
            <div style={{ display: "grid", gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: "var(--dim)", marginBottom: 4 }}>Status</div>
                <select value={statusDraft} onChange={e => { setStatusDraft(e.target.value); setSaved(false); }} style={{ width: "100%", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "8px 10px", fontSize: 12.5 }}>
                  {["Open", "In Progress", "Remediated", "Risk Accepted", "Closed", "Reopened"].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "var(--dim)", marginBottom: 4 }}>Owner</div>
                <input value={ownerDraft} onChange={e => { setOwnerDraft(e.target.value); setSaved(false); }} placeholder="Assignee" style={{ width: "100%", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "8px 10px", fontSize: 12.5 }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button onClick={() => { if (onUpdate) onUpdate(f.id, { status: statusDraft, owner: ownerDraft }); setSaved(true); }} style={{ padding: "8px 14px", borderRadius: 9, border: "none", fontWeight: 700, fontSize: 12.5, color: "#0A0F1A", background: "linear-gradient(135deg, var(--brand), var(--brand-deep))" }}>Save changes</button>
                {saved && <span style={{ fontSize: 11.5, color: "var(--ok)", display: "inline-flex", alignItems: "center", gap: 5 }}><CheckCircle2 size={13} /> Saved</span>}
              </div>
            </div>
          </Card>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 18 }}>
          <Field k="Module" v={f.module} />
          <Field k="Source" v={f.source} mono />
          <Field k="Category" v={f.categoryLabel} />
          <Field k="Comp. controls" v={f.compControls ? "In place" : "None"} />
          <Field k="Application" v={f.app} />
          <Field k="Asset" v={f.server} mono />
          <Field k="CVSS" v={f.cvss} mono />
          <Field k="Owner" v={f.owner} />
          <Field k="Discovered" v={fmt(f.discovered)} mono />
          <Field k="SLA due" v={f.due ? fmt(f.due) : "NA"} mono />
        </div>

        <div style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8 }}>Activity</div>
        <div style={{ display: "grid", gap: 10, fontSize: 12.5, color: "var(--dim)" }}>
          <div style={{ display: "flex", gap: 10 }}><span style={{ width: 7, height: 7, borderRadius: 9, background: "var(--brand)", marginTop: 5 }} /><div><b style={{ color: "var(--text)" }}>Imported</b> from {f.source} · {fmt(f.discovered)}</div></div>
          <div style={{ display: "flex", gap: 10 }}><span style={{ width: 7, height: 7, borderRadius: 9, background: "var(--low)", marginTop: 5 }} /><div>Assigned to <b style={{ color: "var(--text)" }}>{f.owner}</b>, mapped to {f.app}</div></div>
          {f.resolved
            ? <div style={{ display: "flex", gap: 10 }}><span style={{ width: 7, height: 7, borderRadius: 9, background: "var(--ok)", marginTop: 5 }} /><div>Marked <b style={{ color: "var(--ok)" }}>{f.status}</b>{f.closedDate ? " · " + fmt(f.closedDate) : ""}</div></div>
            : <div style={{ display: "flex", gap: 10 }}><span style={{ width: 7, height: 7, borderRadius: 9, background: "var(--high)", marginTop: 5 }} /><div>Status: <b style={{ color: "var(--text)" }}>{f.status}</b> — remediation in progress</div></div>}
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Ingest (generic, tool-agnostic)                                    */
/* ================================================================== */
function Ingest({ onImport, onUploadFile }) {
  const [type, setType] = useState(null);
  const [label, setLabel] = useState("");
  const [edited, setEdited] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [count, setCount] = useState(0);
  const [category, setCategory] = useState("public_app");
  const [compCC, setCompCC] = useState(true);

  const pick = (t) => { setType(t); if (!edited) setLabel(t.name); setPhase("scanning"); setCount(0); setTimeout(() => setPhase("preview"), 1300); };
  const appType = !!type && (type.id === "vapt" || type.id === "sast");
  const opts = appType ? { category, compControls: compCC } : {};
  const src = label || (type ? type.name : "Manual");
  const rows = type ? SCAN_SAMPLES[type.id].map(r => { const x = r.slice(); x[2] = src; return x; }) : [];
  const parsed = type ? buildFindings(rows, 5000, opts) : [];
  const fileName = type ? type.id + "_report_export.csv" : "";
  const tatLabel = appType ? CATEGORY_LABEL[category] + (compCC ? " · controls in place" : " · no controls") : "Internal alert SLA";
  const doImport = () => { onImport(rows, opts); setCount(parsed.length); setPhase("done"); };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card style={{ padding: 20 }}>
        <SectionTitle sub="Works with any scanner, tool, or manual finding set. Upload the export, choose the type of findings, and optionally name the source — it is parsed, normalized, deduplicated and mapped into the tracker.">Ingest report</SectionTitle>

        <div style={{ marginBottom: 14 }}>
          <label style={{ fontSize: 11.5, color: "var(--dim)", display: "block", marginBottom: 6 }}>Source / tool name (optional)</label>
          <input value={label} onChange={e => { setEdited(true); setLabel(e.target.value); }} placeholder="e.g. your scanner or tool name — leave blank to use the type"
            style={{ width: "100%", background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "9px 11px", fontSize: 12.5 }} />
        </div>

        {DEMO ? (
          <div style={{ border: "1.5px dashed var(--border)", borderRadius: 12, padding: "18px 16px", textAlign: "center", marginBottom: 16, background: "var(--surface-2)" }}>
            <UploadCloud size={22} color="var(--faint)" />
            <div style={{ fontSize: 12.5, color: "var(--dim)", marginTop: 6 }}>Drop a report export here — CSV, XML, JSON or PDF</div>
            <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>or choose the type of findings below to parse a sample</div>
          </div>
        ) : (
          <label style={{ display: "block", border: "1.5px dashed var(--border)", borderRadius: 12, padding: "18px 16px", textAlign: "center", marginBottom: 16, background: "var(--surface-2)", cursor: "pointer" }}>
            <input type="file" accept=".csv,text/csv" style={{ display: "none" }}
              onChange={e => { const f = e.target.files && e.target.files[0]; if (f && onUploadFile) onUploadFile(f, { module: type ? type.module : "VAPT", category: appType ? category : "", compControls: compCC, sourceLabel: label || f.name }); e.target.value = ""; }} />
            <UploadCloud size={22} color="var(--faint)" />
            <div style={{ fontSize: 12.5, color: "var(--dim)", marginTop: 6 }}>Click to upload a scanner CSV export — it is parsed and imported</div>
            <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>set the source name / category below first, then upload — or parse a sample</div>
          </label>
        )}

        <div style={{ fontSize: 11.5, color: "var(--dim)", marginBottom: 8 }}>Type of findings</div>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px,1fr))" }}>
          {SOURCE_TYPES.map(s => (
            <button key={s.id} onClick={() => pick(s)} className="lift" style={{
              padding: 14, borderRadius: 12, textAlign: "left", color: "var(--text)",
              border: "1px solid " + (type && type.id === s.id ? s.color : "var(--border)"),
              background: type && type.id === s.id ? "var(--surface-3)" : "var(--surface-2)",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 3, background: s.color }} />
                <span className="display" style={{ fontWeight: 700, fontSize: 13.5 }}>{s.name}</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 8, lineHeight: 1.4 }}>{s.hint}</div>
              <div className="mono" style={{ fontSize: 10.5, color: "var(--dim)", marginTop: 6 }}>→ {s.module}</div>
            </button>
          ))}
        </div>

        {appType && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border-soft)", display: "grid", gap: 12 }}>
            <div style={{ fontSize: 11.5, color: "var(--dim)" }}>TAT inputs <span style={{ color: "var(--faint)" }}>(used for VA/PT & Code Review closure timelines)</span></div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Assessment category" style={{ flex: "1 1 240px", background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 9, padding: "9px 11px", fontSize: 12.5 }}>
                {CATEGORY_OPTS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <button onClick={() => setCompCC(v => !v)} style={{ display: "inline-flex", alignItems: "center", gap: 9, padding: "9px 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 600, border: "1px solid " + (compCC ? "var(--ok)" : "var(--border)"), background: "var(--surface-2)", color: compCC ? "var(--ok)" : "var(--dim)" }}>
                <span style={{ width: 30, height: 16, borderRadius: 999, background: compCC ? "var(--ok)" : "var(--surface-3)", position: "relative" }}>
                  <span style={{ position: "absolute", top: 2, left: compCC ? 16 : 2, width: 12, height: 12, borderRadius: "50%", background: "#fff" }} />
                </span>
                Compensatory controls {compCC ? "in place" : "absent"}
              </button>
            </div>
          </div>
        )}
      </Card>

      {phase === "scanning" && (
        <Card style={{ padding: 26, textAlign: "center" }}>
          <div className="spin" style={{ width: 26, height: 26, border: "3px solid var(--border)", borderTopColor: "var(--brand)", borderRadius: "50%", margin: "0 auto 12px" }} />
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Parsing {fileName}…</div>
          <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 6 }}>extracting findings · normalizing severity · matching assets to applications</div>
        </Card>
      )}

      {(phase === "preview" || phase === "done") && (
        <Card style={{ overflow: "hidden" }}>
          <div style={{ padding: 14, borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {phase === "done"
                  ? <span style={{ color: "var(--ok)", display: "inline-flex", alignItems: "center", gap: 7 }}><CheckCircle2 size={16} /> Imported {count} findings · source “{src}”</span>
                  : <>Parsed <span className="mono" style={{ color: "var(--brand)" }}>{parsed.length}</span> findings · source “{src}”</>}
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 4 }}>TAT: {tatLabel}</div>
              {phase === "preview" && (
                <div style={{ marginTop: 8, fontSize: 11, color: "var(--dim)", lineHeight: 1.5 }}>
                  <div>Severity breakdown: {SEV_ORDER.filter(s => parsed.filter(f => f.severity === s).length).map(s => {
                    const c = parsed.filter(f => f.severity === s).length;
                    return <span key={s} style={{ marginRight: 12 }}><Sev s={s} /> {c}</span>;
                  })}</div>
                </div>
              )}
            </div>
            {phase === "preview" && (
              <button onClick={doImport} style={{ padding: "9px 16px", borderRadius: 9, border: "none", fontWeight: 700, fontSize: 13, color: "#0A0F1A", background: "linear-gradient(135deg, var(--brand), var(--brand-deep))", display: "inline-flex", alignItems: "center", gap: 7 }}>
                <UploadCloud size={15} /> Import {parsed.length}
              </button>
            )}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
              <thead><tr style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase" }}>
                {["Finding", "Severity", "Application", "Asset"].map(h => <th key={h} style={{ textAlign: "left", padding: "9px 14px", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {parsed.map(f => (
                  <tr key={f.id} style={{ borderBottom: "1px solid var(--border-soft)" }}>
                    <td style={{ padding: "10px 14px", fontSize: 12.5, fontWeight: 600 }}>{f.title}</td>
                    <td style={{ padding: "10px 14px" }}><Sev s={f.severity} /></td>
                    <td style={{ padding: "10px 14px", fontSize: 12.5, color: "var(--dim)" }}>{f.app}</td>
                    <td style={{ padding: "10px 14px" }}><span className="mono" style={{ fontSize: 11.5, color: "var(--faint)" }}>{f.server}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/* ================================================================== */
/*  Stakeholder report                                                 */
/* ================================================================== */
function Report({ findings }) {
  const open = findings.filter(f => !f.resolved);
  const closed = findings.filter(f => f.resolved);
  const breached = open.filter(f => f.sla === "Breached");
  const atrisk = open.filter(f => f.sla === "At risk");
  const crit = open.filter(f => f.severity === "Critical");
  const sevData = SEV_ORDER.map(s => ({ name: s, value: open.filter(f => f.severity === s).length, color: SEV_COLOR[s] })).filter(d => d.value);

  const Stat = ({ v, l, c }) => (
    <div style={{ textAlign: "center", padding: "14px 8px", borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
      <div className="display" style={{ fontSize: 26, fontWeight: 700, color: c }}>{v}</div>
      <div style={{ fontSize: 11, color: "var(--dim)", marginTop: 2 }}>{l}</div>
    </div>
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
          <div>
            <div className="display" style={{ fontSize: 18, fontWeight: 700 }}>Security Posture Report</div>
            <div style={{ fontSize: 12, color: "var(--dim)", marginTop: 3 }}>INFOSEC DASHBOARD · period ending 18 Jun 2026</div>
          </div>
          <button onClick={() => window.print()} style={{ padding: "9px 16px", borderRadius: 9, border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text)", fontSize: 13, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 7 }}>
            <FileBarChart size={15} /> Export PDF
          </button>
        </div>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(110px,1fr))", marginTop: 18 }}>
          <Stat v={findings.length} l="Total findings" c="#3D9BF5" />
          <Stat v={closed.length} l="Closed / remediated" c="#25C685" />
          <Stat v={open.length} l="Open / pending" c="#FF8A3D" />
          <Stat v={crit.length} l="Critical open" c="#F0444C" />
          <Stat v={breached.length} l="SLA breached" c="#F0444C" />
          <Stat v={atrisk.length} l="Breaching ≤ 7d" c="#FF8A3D" />
        </div>
      </Card>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(280px,1fr))" }}>
        <Card style={{ padding: 18 }}>
          <SectionTitle sub="Open exposure by severity">Risk profile</SectionTitle>
          <Donut data={sevData} total={open.length} />
        </Card>
        <Card style={{ padding: 18 }}>
          <SectionTitle>Executive summary</SectionTitle>
          <div style={{ fontSize: 13, color: "var(--dim)", lineHeight: 1.65 }}>
            The team is tracking <b style={{ color: "var(--text)" }}>{findings.length}</b> findings, of which <b style={{ color: "var(--ok)" }}>{closed.length}</b> are
            closed ({Math.round(closed.length / findings.length * 100)}% resolution). <b style={{ color: "var(--high)" }}>{open.length}</b> remain open, including
            <b style={{ color: "var(--crit)" }}> {crit.length}</b> critical. <b style={{ color: "var(--crit)" }}>{breached.length}</b> have breached SLA and
            <b style={{ color: "var(--high)" }}> {atrisk.length}</b> will breach within 7 days — these are the priority for the coming week.
            DMZ-facing assets carry the highest concentration of open exposure.
          </div>
          <div style={{ marginTop: 16, display: "grid", gap: 9 }}>
            {[["Closed", closed.length, "#25C685"], ["In progress", findings.filter(f => f.status === "In Progress").length, "#3D9BF5"], ["Open / new", findings.filter(f => f.status === "Open").length, "#FF8A3D"], ["Breaching SLA", breached.length + atrisk.length, "#F0444C"]].map(([l, v, c]) => {
              const pct = Math.round(v / findings.length * 100);
              return (
                <div key={l}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--dim)", marginBottom: 4 }}><span>{l}</span><span className="mono">{v} · {pct}%</span></div>
                  <div style={{ height: 6, borderRadius: 6, background: "var(--track)", overflow: "hidden" }}><div style={{ width: pct + "%", height: "100%", background: c }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card style={{ padding: 18 }}>
        <SectionTitle sub="Open findings grouped by application — share-ready for app owners">Breakdown by application</SectionTitle>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
            <thead><tr style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase" }}>
              {["Application", "Open", "Critical", "Breached", "Zone"].map(h => <th key={h} style={{ textAlign: h === "Application" ? "left" : "center", padding: "9px 12px", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {APPS.map(a => {
                const ao = open.filter(f => f.app === a);
                if (ao.length === 0) return null;
                const z = ao[0].env;
                return (
                  <tr key={a} style={{ borderBottom: "1px solid var(--border-soft)" }}>
                    <td style={{ padding: "10px 12px", fontSize: 12.5, fontWeight: 600 }}>{a}</td>
                    <td className="mono" style={{ padding: "10px 12px", textAlign: "center", fontSize: 13 }}>{ao.length}</td>
                    <td className="mono" style={{ padding: "10px 12px", textAlign: "center" }}><span style={{ color: ao.filter(f => f.severity === "Critical").length ? "var(--crit)" : "var(--faint)" }}>{ao.filter(f => f.severity === "Critical").length}</span></td>
                    <td className="mono" style={{ padding: "10px 12px", textAlign: "center" }}><span style={{ color: ao.filter(f => f.sla === "Breached").length ? "var(--crit)" : "var(--faint)" }}>{ao.filter(f => f.sla === "Breached").length}</span></td>
                    <td style={{ padding: "10px 12px", textAlign: "center" }}><Pill color={ENV_COLOR[z]}>{z}</Pill></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ================================================================== */
/*  TAT policy reference                                               */
/* ================================================================== */
function TatPolicy() {
  const sevRows = ["Critical", "High", "Medium", "Low", "Info"];
  const fmt = v => v == null ? "NA" : v + " days";
  const PolicyTable = ({ title, tbl, note }) => (
    <Card style={{ overflow: "hidden" }}>
      <div style={{ padding: "13px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8 }}>
        <Gauge size={15} color="var(--brand)" />
        <span className="display" style={{ fontWeight: 700, fontSize: 13.5 }}>{title}</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
          <thead><tr style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase" }}>
            {["Severity", "Comp. controls in place", "No comp. control"].map(h => (
              <th key={h} style={{ textAlign: h === "Severity" ? "left" : "center", padding: "9px 14px", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {sevRows.map(s => (
              <tr key={s} style={{ borderBottom: "1px solid var(--border-soft)" }}>
                <td style={{ padding: "10px 14px" }}><Sev s={s} /></td>
                <td className="mono" style={{ padding: "10px 14px", textAlign: "center", fontSize: 12.5, color: tbl.withCC[s] == null ? "var(--faint)" : "var(--text)" }}>{fmt(tbl.withCC[s])}</td>
                <td className="mono" style={{ padding: "10px 14px", textAlign: "center", fontSize: 12.5, color: tbl.noCC[s] == null ? "var(--faint)" : "var(--text)" }}>{fmt(tbl.noCC[s])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <div style={{ padding: "10px 14px", fontSize: 11, color: "var(--faint)", borderTop: "1px solid var(--border-soft)", lineHeight: 1.5 }}>{note}</div>}
    </Card>
  );
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card style={{ padding: 18 }}>
        <SectionTitle sub="High & critical must be attended and fixed immediately, not exceeding the max timeline.">Closure timeline policy (VA & PT SOP)</SectionTitle>
        <div style={{ fontSize: 12.5, color: "var(--dim)", lineHeight: 1.6 }}>
          Every finding's due date is its discovery date plus the TAT below, chosen by assessment category, severity and whether compensatory controls are in place. Compensatory controls extend the allowed window; their absence shortens it. Info findings carry no fixed timeline.
        </div>
      </Card>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))" }}>
        <PolicyTable title={TAT_MATRIX.public_app.label} tbl={TAT_MATRIX.public_app} />
        <PolicyTable title={TAT_MATRIX.private_app.label} tbl={TAT_MATRIX.private_app} />
        <PolicyTable title={TAT_MATRIX.va_server.label} tbl={TAT_MATRIX.va_server} note={"SOP lists the \u201Cno compensatory control\u201D column as NA for servers; the base closure timeline is applied either way. Tell us if it should instead force fix-immediately."} />
        <PolicyTable title={TAT_MATRIX.network.label} tbl={TAT_MATRIX.network} />
      </div>
      <Card style={{ padding: 16, background: "var(--surface-2)" }}>
        <div style={{ fontSize: 11.5, color: "var(--dim)", lineHeight: 1.6 }}>
          <b style={{ color: "var(--text)" }}>DAM, DLP, GRC and TPRM</b> are not part of the VA/PT SOP. They run on a separate internal alert SLA (Critical 15 · High 30 · Medium 45 · Low 90 days), editable independently.
        </div>
      </Card>
    </div>
  );
}

/* ================================================================== */
/*  App shell                                                          */
/* ================================================================== */
export default function App() {
  const [mode, setMode] = useState("dark");
  const light = mode === "light";
  const ctx = { light, c: chartColors(light) };

  const [user, setUser] = useState(null);
  const [view, setView] = useState("Overview");
  const [findings, setFindings] = useState(() => (DEMO ? buildFindings(SEED) : []));
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    if (DEMO) return;
    api.me().then(r => { if (r && r.authenticated) setUser(r.user); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (DEMO || !user) return;
    api.findings().then(list => { if (Array.isArray(list)) setFindings(list.map(reviveFinding)); }).catch(() => {});
  }, [user]);

  const reloadFindings = () => {
    if (DEMO) return;
    api.findings().then(list => { if (Array.isArray(list)) setFindings(list.map(reviveFinding)); }).catch(() => {});
  };

  if (!user) {
    return (
      <ThemeCtx.Provider value={ctx}>
        <div className="abc-app" data-theme={mode} style={{ height: "100vh", overflow: "auto" }}>
          <style>{STYLE}</style>
          <Login onAuth={(role) => { setUser({ role, ...ROLES[role] }); setView("Overview"); }} mode={mode} setMode={setMode} />
        </div>
      </ThemeCtx.Provider>
    );
  }

  const readonly = user.access === "readonly";
  const who = user.who || user.name || user.email || "User";
  const nav = MODULES.filter(m => !(readonly && (m.key === "Ingest" || ["VAPT", "Code Review", "DAM", "DLP", "GRC", "TPRM"].includes(m.key))));
  const importFindings = (rows, opts) => {
    if (DEMO) { setFindings(prev => [...buildFindings(rows, 5000 + prev.length, opts), ...prev]); return; }
    api.ingest({ rows, ...(opts || {}) }).then(reloadFindings).catch(() => {});
  };
  const uploadFile = (file, meta) => {
    if (DEMO) return;
    const fd = new FormData();
    fd.append("file", file);
    if (meta.sourceLabel) fd.append("sourceLabel", meta.sourceLabel);
    if (meta.category) fd.append("category", meta.category);
    fd.append("compControls", meta.compControls ? "true" : "false");
    if (meta.module) fd.append("module", meta.module);
    api.ingestFile(fd).then(reloadFindings).catch(() => {});
  };
  const updateFinding = (id, fields) => {
    if (DEMO) {
      setFindings(prev => prev.map(f => (f.id === id ? reapply(f, fields) : f)));
      setPicked(p => (p && p.id === id ? reapply(p, fields) : p));
      return;
    }
    api.updateFinding(id, fields).then(updated => {
      if (!updated || updated.__unauth) return;
      const rf = reviveFinding(updated);
      setFindings(prev => prev.map(f => (f.id === id ? rf : f)));
      setPicked(p => (p && p.id === id ? rf : p));
    }).catch(() => {});
  };

  const NavBtn = ({ m }) => {
    const Icon = m.icon; const active = view === m.key;
    return (
      <button className="nav-item" onClick={() => { setView(m.key); setPicked(null); }} style={{
        display: "flex", alignItems: "center", gap: 11, width: "100%", padding: "9px 12px", borderRadius: 10,
        border: "none", textAlign: "left", color: active ? "var(--text)" : "var(--dim)",
        background: active ? "var(--surface-3)" : "transparent", fontSize: 13, fontWeight: active ? 600 : 500,
        borderLeft: "2px solid " + (active ? "var(--brand)" : "transparent"),
      }}>
        <Icon size={17} color={active ? "var(--brand)" : "var(--faint)"} /> {m.label}
      </button>
    );
  };

  const title = (MODULES.find(m => m.key === view) || {}).label;

  return (
    <ThemeCtx.Provider value={ctx}>
      <div className="abc-app" data-theme={mode} style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <style>{STYLE}</style>

        <header style={{ height: 58, flexShrink: 0, borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", padding: "0 16px", gap: 14, background: "var(--surface)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, display: "grid", placeItems: "center", background: "linear-gradient(135deg, var(--brand), var(--brand-deep))" }}>
              <ShieldCheck size={19} color="#0A0F1A" />
            </div>
            <div>
              <div className="display" style={{ fontWeight: 700, fontSize: 14, lineHeight: 1, letterSpacing: ".02em" }}>INFOSEC DASHBOARD</div>
              <div style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 2 }}>Security Operations</div>
            </div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
            <ThemeToggle mode={mode} setMode={setMode} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", borderRadius: 9, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <div style={{ width: 26, height: 26, borderRadius: 7, display: "grid", placeItems: "center", background: "var(--surface-3)", fontSize: 11, fontWeight: 700, color: "var(--brand)" }}>{who.split(" ").map(p => p[0]).join("").slice(0, 2)}</div>
              <div style={{ lineHeight: 1.2 }}>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{who}</div>
                <div className="mono" style={{ fontSize: 9.5, color: "var(--faint)" }}>{user.label}</div>
              </div>
            </div>
            <button onClick={() => { if (DEMO) setUser(null); else api.logout(); }} aria-label="Sign out" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 9, padding: 8, color: "var(--dim)" }}><LogOut size={15} /></button>
          </div>
        </header>

        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          <aside className="abc-side" style={{ width: 218, flexShrink: 0, borderRight: "1px solid var(--border)", padding: 12, overflowY: "auto", background: "var(--surface)" }}>
            <div style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", letterSpacing: ".08em", padding: "4px 12px 8px" }}>Modules</div>
            <div style={{ display: "grid", gap: 3 }}>{nav.map(m => <NavBtn key={m.key} m={m} />)}</div>
            {readonly && (
              <div style={{ marginTop: 16, padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)", fontSize: 11, color: "var(--dim)", lineHeight: 1.5 }}>
                <Lock size={13} style={{ marginBottom: 4 }} /><br />Read-only access. Operational modules are limited to the InfoSec team via CyberArk entitlements.
              </div>
            )}
          </aside>

          <main style={{ flex: 1, overflowY: "auto", padding: 18 }}>
            <div className="abc-mobnav" style={{ display: "none", gap: 6, overflowX: "auto", paddingBottom: 12, marginBottom: 4 }}>
              {nav.map(m => {
                const active = view === m.key;
                return <button key={m.key} onClick={() => { setView(m.key); setPicked(null); }} style={{ whiteSpace: "nowrap", padding: "7px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, border: "1px solid " + (active ? "var(--brand)" : "var(--border)"), background: active ? "var(--surface-3)" : "var(--surface-2)", color: active ? "var(--text)" : "var(--dim)" }}>{m.label}</button>;
              })}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
              <div>
                <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>{title}</div>
                <div style={{ fontSize: 12.5, color: "var(--faint)", marginTop: 2 }}>
                  {view === "Overview" ? "Unified posture across VAPT, code review, DAM, DLP, GRC and TPRM"
                    : view === "Ingest" ? "Bring scanner exports into one normalized tracker"
                      : view === "Reports" ? "Generate share-ready reporting for stakeholders"
                        : view === "TAT" ? "Closure timelines applied to every finding"
                          : "Findings for the " + title + " workstream"}
                </div>
              </div>
              {view !== "Overview" && view !== "Ingest" && view !== "Reports" && view !== "TAT" && (
                <Pill color={BRAND_HEX}>{findings.filter(f => f.module === view && !f.resolved).length} open</Pill>
              )}
            </div>

            {view === "Overview" && <Overview findings={findings} onPick={setPicked} />}
            {["VAPT", "Code Review", "DAM", "DLP", "GRC", "TPRM"].includes(view) && <Findings findings={findings} module={view} onPick={setPicked} readonly={readonly} />}
            {view === "Ingest" && <Ingest onImport={importFindings} onUploadFile={uploadFile} />}
            {view === "Reports" && <Report findings={findings} />}
            {view === "TAT" && <TatPolicy />}
          </main>
        </div>

        <Drawer key={picked && picked.id} f={picked} onClose={() => setPicked(null)} onUpdate={updateFinding} readonly={readonly} />

        <style>{`
          @media (max-width: 860px){
            .abc-app .abc-side{display:none;}
            .abc-app .abc-mobnav{display:flex!important;}
            .abc-app .ov-grid{grid-template-columns:1fr!important;}
          }
          @media print{
            .abc-app{height:auto!important;background:#fff!important;}
            .abc-app header,.abc-app aside,.abc-app .abc-mobnav{display:none!important;}
          }
        `}</style>
      </div>
    </ThemeCtx.Provider>
  );
}
