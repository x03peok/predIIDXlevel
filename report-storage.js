"use strict";

window.cpiReportStorage = (() => {
  const keys = {
    simple: "cpi-next-report-simple-saved-v1",
    detailed: "cpi-next-report-detailed-saved-v1",
  };
  const legacyKey = "cpi-next-report-saved-v1";

  function matchesMode(value, simple) {
    try {
      return Boolean(JSON.parse(value)?.state?.simple) === Boolean(simple);
    } catch {
      return false;
    }
  }

  function read(simple) {
    const saved = window.localStorage.getItem(simple ? keys.simple : keys.detailed);
    if (saved !== null) return saved;
    const legacy = window.localStorage.getItem(legacyKey);
    return legacy !== null && matchesMode(legacy, simple) ? legacy : null;
  }

  function write(simple, value) {
    window.localStorage.setItem(simple ? keys.simple : keys.detailed, value);
    const legacy = window.localStorage.getItem(legacyKey);
    if (legacy !== null && matchesMode(legacy, simple)) window.localStorage.removeItem(legacyKey);
  }

  function remove(simple) {
    window.localStorage.removeItem(simple ? keys.simple : keys.detailed);
    const legacy = window.localStorage.getItem(legacyKey);
    if (legacy !== null && matchesMode(legacy, simple)) window.localStorage.removeItem(legacyKey);
  }

  return Object.freeze({ read, write, remove });
})();
