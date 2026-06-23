// API client. With VITE_DEMO=1 the app runs fully offline on built-in seed data
// (no backend, no CyberArk, no SQL Server). Otherwise it talks to the server.
export const DEMO = import.meta.env.VITE_DEMO === "1";

async function req(method, url, body, isForm) {
  const opts = { method, credentials: "include" };
  if (body && !isForm) {
    opts.headers = { "Content-Type": "application/json" };
    opts.body = JSON.stringify(body);
  }
  if (isForm) opts.body = body;
  const res = await fetch(url, opts);
  if (res.status === 401) return { __unauth: true };
  if (!res.ok) throw new Error(method + " " + url + " -> " + res.status);
  const ct = res.headers.get("content-type") || "";
  return ct.includes("application/json") ? res.json() : res.text();
}

// Revive ISO date strings into Date objects so the UI renders them unchanged.
export function reviveFinding(f) {
  return {
    ...f,
    discovered: f.discovered ? new Date(f.discovered) : null,
    due: f.due ? new Date(f.due) : null,
    closedDate: f.closedDate ? new Date(f.closedDate) : null,
  };
}

export const api = {
  me: () => req("GET", "/api/me"),
  findings: () => req("GET", "/api/findings"),
  policy: () => req("GET", "/api/policy"),
  ingest: (payload) => req("POST", "/api/ingest", payload),
  ingestFile: (form) => req("POST", "/api/ingest/file", form, true),
  updateStatus: (id, status) => req("POST", "/api/findings/" + id + "/status", { status }),
  updateFinding: (id, fields) => req("PATCH", "/api/findings/" + id, fields),
  login: (role) => {
    window.location.href = "/auth/login" + (role ? "?role=" + role : "");
  },
  logout: () => {
    window.location.href = "/auth/logout";
  },
};
