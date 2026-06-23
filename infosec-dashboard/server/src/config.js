// Central configuration. Everything is driven by environment variables so the
// same build runs in demo mode (no infra) or production (SQL Server + CyberArk).
try { require("dotenv").config(); } catch (e) { /* dotenv optional; env may be set by the platform */ }

const AUTH_MODE = (process.env.AUTH_MODE || "demo").toLowerCase(); // demo | saml | oidc
const DEMO = AUTH_MODE === "demo";

const config = {
  port: parseInt(process.env.PORT || "8080", 10),
  authMode: AUTH_MODE,
  demo: DEMO,
  appBaseUrl: process.env.APP_BASE_URL || "http://localhost:8080",
  sessionSecret: process.env.SESSION_SECRET || "dev-insecure-secret-change-me",

  // SQL Server is used only when configured AND not in demo mode.
  useDb: !DEMO && !!process.env.DB_SERVER,
  db: {
    server: process.env.DB_SERVER || "",
    port: parseInt(process.env.DB_PORT || "1433", 10),
    database: process.env.DB_NAME || "infosec",
    user: process.env.DB_USER || "",
    password: process.env.DB_PASSWORD || "",
    options: {
      encrypt: (process.env.DB_ENCRYPT || "true") === "true",
      trustServerCertificate: (process.env.DB_TRUST_CERT || "true") === "true",
    },
  },

  // CyberArk Identity via SAML 2.0
  saml: {
    entryPoint: process.env.SAML_ENTRY_POINT || "",          // IdP SSO URL
    issuer: process.env.SAML_ISSUER || "infosec-dashboard",  // SP entity id
    callbackUrl: process.env.SAML_CALLBACK_URL || "",        // ACS URL (this app)
    idpCert: (process.env.SAML_IDP_CERT || "").replace(/\\n/g, "\n"), // IdP x509 (PEM)
    nameAttribute: process.env.SAML_NAME_ATTRIBUTE || "displayName",
    emailAttribute: process.env.SAML_EMAIL_ATTRIBUTE || "email",
    groupAttribute: process.env.SAML_GROUP_ATTRIBUTE || "groups",
  },

  // CyberArk Identity via OpenID Connect
  oidc: {
    issuer: process.env.OIDC_ISSUER || "",                   // discovery URL
    clientId: process.env.OIDC_CLIENT_ID || "",
    clientSecret: process.env.OIDC_CLIENT_SECRET || "",
    callbackUrl: process.env.OIDC_CALLBACK_URL || "",
    scope: process.env.OIDC_SCOPE || "openid profile email groups",
    groupClaim: process.env.OIDC_GROUP_CLAIM || "groups",
  },

  // RBAC: CyberArk group -> app role. Anyone not in a group gets read-only.
  roles: {
    lead: process.env.ROLE_LEAD_GROUP || "INFOSEC-LEADS",
    analyst: process.env.ROLE_ANALYST_GROUP || "INFOSEC-ANALYSTS",
    stakeholder: process.env.ROLE_STAKEHOLDER_GROUP || "INFOSEC-STAKEHOLDERS",
  },
};

module.exports = config;
