// Tolerant CSV parsing (no external deps) + a generic scanner-export normalizer.
// Real scanner CSVs vary; this maps common column names. Add format-specific
// parsers here (e.g. Nessus .nessus XML, Fortify .fpr) as needed.

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') {
        q = false;
      } else cur += c;
    } else {
      if (c === '"') q = true;
      else if (c === ",") {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((l) => {
    const cells = parseCsvLine(l);
    const obj = {};
    header.forEach((h, i) => {
      obj[h] = cells[i] !== undefined ? cells[i] : "";
    });
    return obj;
  });
}

const SEV = {
  critical: "Critical", high: "High", medium: "Medium", med: "Medium",
  low: "Low", info: "Info", informational: "Info", none: "Info",
};
function normSeverity(v) {
  if (v === undefined || v === null || v === "") return "Medium";
  const s = String(v).toLowerCase().trim();
  if (SEV[s]) return SEV[s];
  const n = parseFloat(s);
  if (!isNaN(n)) {
    if (n >= 9) return "Critical";
    if (n >= 7) return "High";
    if (n >= 4) return "Medium";
    if (n > 0) return "Low";
    return "Info";
  }
  return "Medium";
}

function pick(obj, keys) {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== "") return obj[k];
  }
  return "";
}

// Map arbitrary scanner CSV rows to normalized finding inputs.
function normalizeRows(rows) {
  return rows.map((r) => ({
    title:
      pick(r, ["title", "name", "plugin name", "vulnerability", "finding", "issue", "qid title", "synopsis", "threat"]) ||
      "Untitled finding",
    severity: normSeverity(pick(r, ["severity", "risk", "criticality", "severity level", "cvss", "cvss3 base score"])),
    app: pick(r, ["application", "app", "asset group", "site", "web application"]) || "Unassigned",
    server: pick(r, ["host", "asset", "ip", "ip address", "dns name", "hostname", "fqdn", "netbios"]) || "—",
    cvss: pick(r, ["cvss", "cvss3 base score", "cvss base score"]) || "",
  }));
}

module.exports = { parseCsv, normalizeRows, normSeverity };
