// Protected API. Reads need a session; writes need analyst/lead role.
const express = require("express");
const multer = require("multer");
const store = require("./store");
const { requireAuth, requireRole } = require("./auth");
const { TAT_MATRIX, FALLBACK_SLA, CATEGORY_OPTS } = require("./tat");
const { parseCsv, normalizeRows } = require("./parsers");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const router = express.Router();

router.use(requireAuth);

// TAT policy (so the frontend can render the SOP from one source of truth).
router.get("/policy", (req, res) => {
  res.json({ matrix: TAT_MATRIX, categories: CATEGORY_OPTS, fallback: FALLBACK_SLA });
});

// All findings, enriched with live TAT / SLA state.
router.get("/findings", async (req, res, next) => {
  try {
    res.json(await store.list());
  } catch (e) {
    next(e);
  }
});

// Update a finding's status (recomputes SLA).
router.post("/findings/:id/status", requireRole(["analyst", "lead"]), async (req, res, next) => {
  try {
    const updated = await store.updateStatus(req.params.id, req.body.status);
    if (!updated) return res.status(404).json({ error: "not found" });
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Update a finding's status and/or owner.
router.patch("/findings/:id", requireRole(["analyst", "lead"]), async (req, res, next) => {
  try {
    const { status, owner } = req.body || {};
    const fields = {};
    if (status !== undefined) fields.status = status;
    if (owner !== undefined) fields.owner = owner;
    const updated = await store.update(req.params.id, fields);
    if (!updated) return res.status(404).json({ error: "not found" });
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Ingest JSON rows (frontend seed-shaped arrays) or finding objects.
router.post("/ingest", requireRole(["analyst", "lead"]), async (req, res, next) => {
  try {
    const body = req.body || {};
    const opts = {
      sourceLabel: body.sourceLabel,
      category: body.category,
      compControls: body.compControls,
      module: body.module,
    };
    let inputs = [];
    if (Array.isArray(body.rows)) {
      inputs = body.rows.map((r) =>
        Array.isArray(r)
          ? { title: r[0], module: r[1], source: r[2], severity: r[3], app: r[4], env: r[5], server: r[6], owner: r[7], status: r[9] || "Open" }
          : r
      );
    } else if (Array.isArray(body.findings)) {
      inputs = body.findings;
    }
    const made = await store.create(inputs, opts);
    res.json({ imported: made.length, findings: made });
  } catch (e) {
    next(e);
  }
});

// Ingest an uploaded scanner CSV export.
router.post("/ingest/file", requireRole(["analyst", "lead"]), upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "no file" });
    const rows = parseCsv(req.file.buffer.toString("utf8"));
    const module = req.body.module || "VAPT";
    const inputs = normalizeRows(rows).map((x) => ({ ...x, module }));
    const opts = {
      sourceLabel: req.body.sourceLabel || req.file.originalname,
      category: req.body.category,
      compControls: req.body.compControls === "true" || req.body.compControls === true,
      module,
    };
    const made = await store.create(inputs, opts);
    res.json({ imported: made.length, findings: made });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
