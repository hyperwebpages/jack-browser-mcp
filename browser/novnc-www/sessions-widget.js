(function () {
  const BAR_ID = "jack-session-bar";
  const tokenApi = window.cloudBrowserSessionApiToken;

  if (!tokenApi) {
    console.error("sessions-widget: session-api-token.js must load first");
    return;
  }

  function authHeaders(allowPrompt) {
    const token = tokenApi.getToken(
      allowPrompt === false ? { allowPrompt: false } : undefined
    );
    if (!token) return null;
    return { Authorization: `Bearer ${token}` };
  }

  function ensureBar() {
    let bar = document.getElementById(BAR_ID);
    if (bar) return bar;
    bar = document.createElement("p");
    bar.id = BAR_ID;
    bar.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:99999;margin:0;padding:8px 10px;" +
      "background:rgba(20,24,34,0.92);color:#fff;font:14px/1.3 system-ui,sans-serif;" +
      "display:flex;gap:8px;flex-wrap:wrap;align-items:center;";
    document.body.prepend(bar);
    reserveSpaceBelowBar(bar);
    return bar;
  }

  /** Keep the noVNC screen below the fixed bar so the remote browser's top (tabs, address bar) stays visible. */
  function reserveSpaceBelowBar(bar) {
    function apply() {
      const container = document.getElementById("noVNC_container");
      if (!container) return;
      Object.assign(container.style, {
        position: "fixed",
        top: `${bar.offsetHeight}px`,
        left: "0",
        right: "0",
        bottom: "0",
        width: "auto",
        height: "auto",
      });
      window.dispatchEvent(new Event("resize")); // noVNC rescales on resize
    }
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(apply).observe(bar);
    }
    apply();
  }

  async function loadSessions(retryingAfter401) {
    const headers = authHeaders();
    if (!headers) throw new Error("session token required");
    const res = await fetch("/session-api/sessions", { headers });
    if (res.status === 401) {
      if (retryingAfter401) throw new Error("session token unauthorized");
      tokenApi.clearToken();
      const retryHeaders = authHeaders(true);
      if (!retryHeaders) throw new Error("session token unauthorized");
      const retry = await fetch("/session-api/sessions", { headers: retryHeaders });
      if (retry.status === 401) throw new Error("session token unauthorized");
      if (!retry.ok) throw new Error("sessions unavailable");
      const data = await retry.json();
      return data.sessions || [];
    }
    if (!res.ok) throw new Error("sessions unavailable");
    const data = await res.json();
    return data.sessions || [];
  }

  async function focusSession(id) {
    const headers = authHeaders(false);
    if (!headers) return;
    await fetch(`/session-api/focus/${encodeURIComponent(id)}`, {
      method: "POST",
      headers,
    });
    await render();
  }

  async function render() {
    const bar = ensureBar();
    bar.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = "Sessions";
    bar.appendChild(title);
    try {
      const sessions = await loadSessions(false);
      if (!sessions.length) {
        const empty = document.createElement("span");
        empty.textContent = "No active sessions";
        bar.appendChild(empty);
        return;
      }
      const select = document.createElement("select");
      select.style.cssText = "max-width:55vw;";
      for (const s of sessions) {
        const opt = document.createElement("option");
        opt.value = s.id;
        const label = s.label || s.id.slice(0, 8);
        opt.textContent = `${label} — ${s.currentUrl || "about:blank"}`;
        if (s.focused) opt.selected = true;
        select.appendChild(opt);
      }
      select.addEventListener("change", () => {
        void focusSession(select.value);
      });
      bar.appendChild(select);
      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.textContent = "Refresh";
      refresh.addEventListener("click", () => void render());
      bar.appendChild(refresh);
    } catch (e) {
      const err = document.createElement("span");
      err.textContent =
        String(e.message) === "session token unauthorized"
          ? "Invalid session token — enter a new one when prompted, or open with ?session_token= once"
          : String(e.message) === "session token required"
            ? "Session API token required"
            : "Session list unavailable";
      bar.appendChild(err);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    tokenApi.syncFromUrl();
    void render();
    setInterval(() => void render(), 15000);
  });
})();