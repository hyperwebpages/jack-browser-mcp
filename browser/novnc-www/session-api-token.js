/** Persist Session API bearer token (localStorage); ingest ?session_token= once. */
(function (global) {
  const STORAGE_KEY = "jack_session_api_token";
  const PROMPT_MSG =
    "Session API token (from server .env SESSION_API_TOKEN):";

  function storageGet() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function storageSet(value) {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* private mode / blocked */
    }
  }

  function storageClear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  function readTokenFromUrl() {
    const params = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    return params.get("session_token") || hash.get("session_token");
  }

  function stripTokenFromUrl() {
    const url = new URL(location.href);
    let changed = false;
    if (url.searchParams.has("session_token")) {
      url.searchParams.delete("session_token");
      changed = true;
    }
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
    if (hashParams.has("session_token")) {
      hashParams.delete("session_token");
      const rest = hashParams.toString();
      url.hash = rest ? `#${rest}` : "";
      changed = true;
    }
    if (changed) {
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }

  /** URL token → storage + clean address; otherwise return stored token (no prompt). */
  function syncFromUrl() {
    const fromUrl = readTokenFromUrl();
    if (fromUrl) {
      const trimmed = fromUrl.trim();
      if (trimmed) storageSet(trimmed);
      stripTokenFromUrl();
      return trimmed;
    }
    return storageGet() || "";
  }

  function getToken(options) {
    const allowPrompt = !options || options.allowPrompt !== false;
    const synced = syncFromUrl();
    if (synced) return synced;
    if (!allowPrompt) return "";
    const prompted = window.prompt(PROMPT_MSG);
    if (!prompted) return "";
    const trimmed = prompted.trim();
    if (trimmed) storageSet(trimmed);
    return trimmed;
  }

  function clearToken() {
    storageClear();
  }

  global.cloudBrowserSessionApiToken = {
    syncFromUrl,
    getToken,
    clearToken,
  };
})(window);