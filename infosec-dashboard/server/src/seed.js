const { inferCategory, hashStr, decorate, cvssFor, DAY } = require("./tat");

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

// Build the demo findings relative to "now" so SLA states stay live.
function buildSeed(now = new Date()) {
  return SEED.map((r, i) => {
    const [t, m, src, sev, app, env, srv, own, d, st, cl] = r;
    const base = {
      id: "VLN-" + (1000 + i),
      title: t, module: m, source: src, severity: sev, app, env, server: srv,
      owner: own, status: st,
      category: inferCategory(m, t, env, srv),
      compControls: hashStr(t + srv) % 100 < 55,
      discovered: new Date(now.getTime() - d * DAY),
      closedDate: cl != null ? new Date(now.getTime() - cl * DAY) : null,
      cvss: cvssFor(sev),
    };
    return decorate(base, now);
  });
}

module.exports = { SEED, buildSeed };
