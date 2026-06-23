// Authentication + RBAC.
//   AUTH_MODE=demo  -> no CyberArk; a click signs you in as a chosen role (for demos)
//   AUTH_MODE=saml  -> CyberArk Identity via SAML 2.0
//   AUTH_MODE=oidc  -> CyberArk Identity via OpenID Connect
const express = require("express");
const session = require("express-session");
const config = require("./config");

/* ----------------------------- RBAC ----------------------------- */
function roleFromGroups(groups) {
  const g = (Array.isArray(groups) ? groups : [groups]).filter(Boolean).map(String);
  const has = (name) => g.some((x) => x === name || x.toLowerCase().includes(String(name).toLowerCase()));
  if (has(config.roles.lead)) return "lead";
  if (has(config.roles.analyst)) return "analyst";
  if (has(config.roles.stakeholder)) return "stakeholder";
  return "stakeholder"; // least privilege by default
}
const accessForRole = (role) => (role === "stakeholder" ? "readonly" : "full");
const ROLE_LABEL = { analyst: "InfoSec Analyst", lead: "InfoSec Lead", stakeholder: "Business Stakeholder" };
function toUser({ name, email, groups, role }) {
  const r = role || roleFromGroups(groups);
  const display = name || email || "User";
  return { name: display, who: display, email: email || "", role: r, access: accessForRole(r), label: ROLE_LABEL[r] };
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: "unauthorized" });
}
function requireRole(roles) {
  return (req, res, next) => {
    const u = req.session && req.session.user;
    if (!u) return res.status(401).json({ error: "unauthorized" });
    if (!roles.includes(u.role)) return res.status(403).json({ error: "forbidden" });
    next();
  };
}

/* --------------------------- mounting --------------------------- */
async function mountAuth(app) {
  app.set("trust proxy", 1);
  app.use(
    session({
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.appBaseUrl.startsWith("https"),
        maxAge: 8 * 3600 * 1000,
      },
    })
  );

  app.get("/api/me", (req, res) => {
    const u = req.session && req.session.user;
    res.json({ authenticated: !!u, demo: config.demo, user: u || null });
  });

  app.get("/auth/logout", (req, res) => {
    if (req.session) req.session.destroy(() => res.redirect("/"));
    else res.redirect("/");
  });

  // ---- Demo: no identity provider ----
  if (config.demo) {
    app.get("/auth/login", (req, res) => {
      const role = ["analyst", "lead", "stakeholder"].includes(req.query.role) ? req.query.role : "analyst";
      const who = { analyst: "R. Sharma", lead: "Priya Nair", stakeholder: "CISO Office" }[role];
      req.session.user = toUser({ name: who, email: role + "@demo.local", role });
      res.redirect("/");
    });
    return;
  }

  // ---- CyberArk Identity via SAML 2.0 ----
  if (config.authMode === "saml") {
    const passport = require("passport");
    const { Strategy } = require("@node-saml/passport-saml");
    passport.use(
      "saml",
      new Strategy(
        {
          entryPoint: config.saml.entryPoint,
          issuer: config.saml.issuer,
          callbackUrl: config.saml.callbackUrl,
          idpCert: config.saml.idpCert,
          wantAuthnResponseSigned: true,
        },
        (profile, done) => {
          const groups =
            profile[config.saml.groupAttribute] ||
            profile["http://schemas.xmlsoap.org/claims/Group"] ||
            [];
          const user = toUser({
            name: profile[config.saml.nameAttribute] || profile.displayName,
            email: profile[config.saml.emailAttribute] || profile.nameID,
            groups,
          });
          done(null, user);
        },
        (profile, done) => done(null, profile)
      )
    );
    app.use(passport.initialize());
    app.get("/auth/login", passport.authenticate("saml", { session: false }));
    app.post(
      "/auth/callback",
      express.urlencoded({ extended: false }),
      passport.authenticate("saml", { session: false, failureRedirect: "/?auth=failed" }),
      (req, res) => {
        req.session.user = req.user;
        res.redirect("/");
      }
    );
    return;
  }

  // ---- CyberArk Identity via OpenID Connect ----
  if (config.authMode === "oidc") {
    const { Issuer, generators } = require("openid-client");
    const issuer = await Issuer.discover(config.oidc.issuer);
    const client = new issuer.Client({
      client_id: config.oidc.clientId,
      client_secret: config.oidc.clientSecret,
      redirect_uris: [config.oidc.callbackUrl],
      response_types: ["code"],
    });
    app.get("/auth/login", (req, res) => {
      const state = generators.state();
      const nonce = generators.nonce();
      req.session.oidc = { state, nonce };
      res.redirect(client.authorizationUrl({ scope: config.oidc.scope, state, nonce }));
    });
    app.get("/auth/callback", async (req, res) => {
      try {
        const params = client.callbackParams(req);
        const { state, nonce } = req.session.oidc || {};
        const tokenSet = await client.callback(config.oidc.callbackUrl, params, { state, nonce });
        const claims = tokenSet.claims();
        const groups = claims[config.oidc.groupClaim] || [];
        req.session.user = toUser({ name: claims.name, email: claims.email, groups });
        delete req.session.oidc;
        res.redirect("/");
      } catch (e) {
        console.error("OIDC callback error:", e.message);
        res.redirect("/?auth=failed");
      }
    });
    return;
  }

  throw new Error("Unknown AUTH_MODE: " + config.authMode);
}

module.exports = { mountAuth, requireAuth, requireRole };
