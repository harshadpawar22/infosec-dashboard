// Data access. Exposes the same interface whether backed by SQL Server or
// the in-memory demo dataset; both return findings enriched by the shared TAT logic.
const config = require("./config");
const { buildSeed } = require("./seed");
const { decorate, inferCategory, cvssFor } = require("./tat");
const { getSql, getPool } = require("./db");

// Normalise arbitrary finding inputs (from ingest) into full raw findings,
// applying ingest-level overrides (category / compensatory controls / source).
function makeInputs(inputs, opts = {}) {
  const now = new Date();
  return inputs.map((inp) => {
    const env = inp.env || "Internal";
    const module = inp.module || opts.module || "VAPT";
    const category = opts.category !== undefined && opts.category !== ""
      ? opts.category
      : (inp.category !== undefined ? inp.category : inferCategory(module, inp.title, env, inp.server));
    const compControls = opts.compControls !== undefined
      ? !!opts.compControls
      : (inp.compControls !== undefined ? !!inp.compControls : true);
    return {
      title: inp.title || "Untitled finding",
      module,
      source: opts.sourceLabel || inp.source || "Manual",
      severity: inp.severity || "Medium",
      app: inp.app || "Unassigned",
      env,
      server: inp.server || "—",
      owner: inp.owner || "Unassigned",
      status: inp.status || "Open",
      category,
      compControls,
      discovered: inp.discovered ? new Date(inp.discovered) : now,
      closedDate: null,
      cvss: inp.cvss || cvssFor(inp.severity || "Medium"),
    };
  });
}

/* ----------------------- in-memory store (demo) ----------------------- */
let mem = null;
function ensureMem() {
  if (!mem) mem = buildSeed(new Date());
  return mem;
}
const memoryStore = {
  async list() {
    return ensureMem();
  },
  async create(inputs, opts) {
    const now = new Date();
    const base = makeInputs(inputs, opts);
    const start = 5000 + ensureMem().length;
    const made = base.map((b, i) => decorate({ id: "VLN-" + (start + i), ...b }, now));
    mem = [...made, ...ensureMem()];
    return made;
  },
  async updateStatus(id, status) {
    const now = new Date();
    const cur = ensureMem().find((x) => x.id === id);
    if (!cur) return null;
    const closed = ["Closed", "Remediated", "Risk Accepted"].includes(status);
    const dec = decorate({ ...cur, status, closedDate: closed ? now : cur.closedDate }, now);
    mem = ensureMem().map((x) => (x.id === id ? dec : x));
    return dec;
  },
  async update(id, fields) {
    const now = new Date();
    const cur = ensureMem().find((x) => x.id === id);
    if (!cur) return null;
    const merged = { ...cur, ...fields };
    const closed = ["Closed", "Remediated", "Risk Accepted"].includes(merged.status);
    const dec = decorate({ ...merged, closedDate: closed ? (cur.closedDate || now) : null }, now);
    mem = ensureMem().map((x) => (x.id === id ? dec : x));
    return dec;
  },
};

/* ----------------------- SQL Server store ----------------------- */
function rowToFinding(r, now) {
  return decorate(
    {
      id: r.id,
      title: r.title,
      module: r.module,
      source: r.source,
      severity: r.severity,
      app: r.app,
      env: r.environment,
      server: r.asset,
      owner: r.owner,
      status: r.status,
      category: r.category,
      compControls: !!r.comp_controls,
      discovered: r.discovered_at,
      closedDate: r.closed_at,
      cvss: r.cvss,
    },
    now
  );
}
const sqlStore = {
  async list() {
    const pool = await getPool();
    const res = await pool.request().query("SELECT * FROM findings ORDER BY discovered_at DESC");
    const now = new Date();
    return res.recordset.map((r) => rowToFinding(r, now));
  },
  async create(inputs, opts) {
    const pool = await getPool();
    const base = makeInputs(inputs, opts);
    const now = new Date();
    const sql = getSql();
    const made = [];
    for (const b of base) {
      const dec = decorate({ id: "TEMP", ...b }, now);
      const req = pool.request();
      req.input("title", sql.NVarChar, b.title);
      req.input("module", sql.NVarChar, b.module);
      req.input("source", sql.NVarChar, b.source);
      req.input("severity", sql.NVarChar, b.severity);
      req.input("app", sql.NVarChar, b.app);
      req.input("environment", sql.NVarChar, b.env);
      req.input("asset", sql.NVarChar, b.server);
      req.input("owner", sql.NVarChar, b.owner);
      req.input("status", sql.NVarChar, b.status);
      req.input("category", sql.NVarChar, b.category);
      req.input("comp_controls", sql.Bit, b.compControls ? 1 : 0);
      req.input("cvss", sql.NVarChar, b.cvss);
      req.input("tat_days", sql.Int, dec.tatDays);
      req.input("discovered_at", sql.DateTime2, b.discovered);
      req.input("due_at", sql.DateTime2, dec.due);
      const out = await req.query(
        "INSERT INTO findings (title, module, source, severity, app, environment, asset, owner, status, category, comp_controls, cvss, tat_days, discovered_at, due_at, created_at, updated_at) " +
          "OUTPUT INSERTED.* " +
          "VALUES (@title, @module, @source, @severity, @app, @environment, @asset, @owner, @status, @category, @comp_controls, @cvss, @tat_days, @discovered_at, @due_at, SYSUTCDATETIME(), SYSUTCDATETIME())"
      );
      made.push(rowToFinding(out.recordset[0], now));
    }
    return made;
  },
  async updateStatus(id, status) {
    const pool = await getPool();
    const now = new Date();
    const sql = getSql();
    const closed = ["Closed", "Remediated", "Risk Accepted"].includes(status);
    const req = pool.request();
    req.input("id", sql.NVarChar, id);
    req.input("status", sql.NVarChar, status);
    req.input("closed_at", sql.DateTime2, closed ? now : null);
    const out = await req.query(
      "UPDATE findings SET status=@status, closed_at=@closed_at, updated_at=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE id=@id"
    );
    if (!out.recordset.length) return null;
    return rowToFinding(out.recordset[0], now);
  },
  async update(id, fields) {
    const pool = await getPool();
    const now = new Date();
    const sql = getSql();
    const req = pool.request();
    req.input("id", sql.NVarChar, id);
    const sets = [];
    if (fields.status !== undefined) {
      sets.push("status=@status");
      req.input("status", sql.NVarChar, fields.status);
      const closed = ["Closed", "Remediated", "Risk Accepted"].includes(fields.status);
      sets.push("closed_at=@closed_at");
      req.input("closed_at", sql.DateTime2, closed ? now : null);
    }
    if (fields.owner !== undefined) {
      sets.push("owner=@owner");
      req.input("owner", sql.NVarChar, fields.owner);
    }
    if (!sets.length) return null;
    sets.push("updated_at=SYSUTCDATETIME()");
    const out = await req.query("UPDATE findings SET " + sets.join(", ") + " OUTPUT INSERTED.* WHERE id=@id");
    if (!out.recordset.length) return null;
    return rowToFinding(out.recordset[0], now);
  },
};

module.exports = config.useDb ? sqlStore : memoryStore;
