(function (root) {
  "use strict";

  const SAFE_TOKEN = /^[a-z0-9._~/-]+$/;
  const APP_STORE_URL = /^https:\/\/apps\.apple\.com\//;

  function utf8Length(value) {
    return new TextEncoder().encode(value).length;
  }

  function isValidLocalDateKey(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  }

  function resolveToken(token, config) {
    if (typeof token !== "string" || !token || utf8Length(token) > 160) return null;
    if (!SAFE_TOKEN.test(token) || token.includes("//") || token.includes("..")) return null;

    for (const group of config.route_groups || []) {
      const pattern = new RegExp(group.pattern);
      if (!pattern.test(token)) continue;
      if (group.validator === "optional-valid-local-date") {
        const pieces = token.split("/");
        if (pieces.length === 3 && !isValidLocalDateKey(pieces[2])) return null;
      }
      const cppURL = group.cpp_id === "primary"
        ? config.app_store.primary_url
        : config.app_store.custom_product_page_urls[group.cpp_id];
      return {
        group: group,
        appURL: `${config.app_scheme}://${token}`,
        appStoreURL: typeof cppURL === "string" && APP_STORE_URL.test(cppURL) ? cppURL : null
      };
    }
    return null;
  }

  function showRoutePanel(document, state) {
    const panel = document.getElementById("shared-route");
    const support = document.getElementById("support-content");
    panel.hidden = false;
    support.hidden = true;
    document.getElementById("route-title").textContent = state.title;
    document.getElementById("route-detail").textContent = state.detail;
  }

  function renderInvalid(document) {
    showRoutePanel(document, {
      title: "This shared link is unavailable",
      detail: "Sky Signal could not validate a privacy-safe destination. No profile or birth information was opened."
    });
    document.getElementById("open-app").hidden = true;
    document.getElementById("store-link").hidden = true;
    document.getElementById("store-pending").textContent = "Ask the sender to share a new card from Sky Signal.";
  }

  function renderResolved(document, resolved, config) {
    showRoutePanel(document, resolved.group);
    const openApp = document.getElementById("open-app");
    openApp.href = resolved.appURL;
    openApp.hidden = false;

    const storeLink = document.getElementById("store-link");
    const pending = document.getElementById("store-pending");
    if (resolved.appStoreURL) {
      storeLink.href = resolved.appStoreURL;
      storeLink.hidden = false;
      pending.textContent = "If Sky Signal is not installed, use its matching App Store page.";
    } else {
      storeLink.hidden = true;
      pending.textContent = config.app_store.pending_message;
    }
  }

  async function initialize(document, location, fetcher) {
    const values = new URLSearchParams(location.search).getAll("open");
    if (values.length === 0) return;
    if (values.length !== 1) {
      renderInvalid(document);
      return;
    }
    try {
      const response = await fetcher("route-config.json", { cache: "no-store", credentials: "omit" });
      if (!response.ok) throw new Error("route config unavailable");
      const config = await response.json();
      const resolved = resolveToken(values[0], config);
      if (!resolved) {
        renderInvalid(document);
        return;
      }
      renderResolved(document, resolved, config);
    } catch (_) {
      showRoutePanel(document, {
        title: "This destination is temporarily unavailable",
        detail: "Sky Signal did not open an unverified route. Try again after the support page is updated."
      });
      document.getElementById("open-app").hidden = true;
      document.getElementById("store-link").hidden = true;
      document.getElementById("store-pending").textContent = "No App Store fallback was substituted.";
    }
  }

  const api = { isValidLocalDateKey, resolveToken };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") {
    window.SkySignalLanding = api;
    window.addEventListener("DOMContentLoaded", function () {
      initialize(window.document, window.location, window.fetch.bind(window));
    });
  }
}(typeof globalThis !== "undefined" ? globalThis : this));
