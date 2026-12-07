"use strict";

// Share payloads are opaque and self-validating, but not cryptographic signatures.
// A static client cannot keep a signing secret, so the checksum is for corruption
// detection while the renderer still validates every field before displaying it.
(function initializeCpiSharePayload() {
  const version = 1;
  const typeCodes = Object.freeze({ overview: "o", history: "h", daily: "d" });
  const typePages = Object.freeze({ overview: "share-overview.html", history: "share-history.html", daily: "share-daily.html" });
  const typeNames = Object.freeze({ o: "overview", h: "history", d: "daily" });
  const allowedTypes = new Set(Object.keys(typeCodes));
  const maxPayloadLength = 12000;
  const historyLimit = 20;
  const historyStatuses = ["unregistered", "unowned", "no-play", "failed", "assisted", "easy", "clear", "hard"];

  function decodeHistoryEntry(entry) {
    if (!Array.isArray(entry) || entry.length !== 4) return null;
    const [id, before, after, pred] = entry;
    if (typeof id !== "string" || !/^\d{1,16}$/.test(id)
      || !Number.isInteger(before) || !historyStatuses[before]
      || !Number.isInteger(after) || after < 4 || !historyStatuses[after]
      || (pred !== null && (!Number.isInteger(pred) || Math.abs(pred) > 10000))) return null;
    return { i: id, b: historyStatuses[before], s: historyStatuses[after], p: pred === null ? null : pred / 100 };
  }

  function encodeHistoryEntry({ i, b, s, p }) {
    const entry = [i, historyStatuses.indexOf(b), historyStatuses.indexOf(s), p === null ? null : Math.round(p * 100)];
    return decodeHistoryEntry(entry) ? entry : null;
  }

  function encodeHistoryGrowthCard(card) {
    if (card?.type === "best-clear") return [0];
    const importance = card?.importance === "major" ? 0 : card?.importance === "regular" ? 1 : -1;
    const label = String(card?.label ?? "");
    const value = Number(card?.value);
    if (card?.type !== "achievement" || importance < 0 || !label || label.length > 120
      || !Number.isInteger(value) || value < 1 || value > 99999) return null;
    return [1, importance, label, value];
  }

  function decodeHistoryGrowthCard(entry) {
    if (!Array.isArray(entry)) return null;
    if (entry.length === 1 && entry[0] === 0) {
      return { type: "best-clear", importance: "major", label: "ベストクリア更新！" };
    }
    if (entry.length !== 4 || entry[0] !== 1 || ![0, 1].includes(entry[1])
      || typeof entry[2] !== "string" || !entry[2] || entry[2].length > 120
      || !Number.isInteger(entry[3]) || entry[3] < 1 || entry[3] > 99999) return null;
    return {
      type: "achievement",
      importance: entry[1] === 0 ? "major" : "regular",
      label: entry[2],
      value: entry[3],
    };
  }

  function encodeUtf8(value) {
    const text = String(value ?? "");
    if (typeof TextEncoder === "function") return new TextEncoder().encode(text);
    const encoded = unescape(encodeURIComponent(text));
    return Uint8Array.from(encoded, (character) => character.charCodeAt(0));
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder === "function") return new TextDecoder().decode(bytes);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return decodeURIComponent(escape(binary));
  }

  function toBase64Url(value) {
    const bytes = encodeUtf8(value);
    let binary = "";
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }

  function fromBase64Url(value) {
    const normalized = String(value ?? "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    if (!normalized || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
      throw new Error("Invalid share payload encoding.");
    }
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return decodeUtf8(bytes);
  }

  function hash(value) {
    let result = 0x811c9dc5;
    for (const character of String(value ?? "")) {
      result ^= character.charCodeAt(0);
      result = Math.imul(result, 0x01000193);
    }
    return (result >>> 0).toString(16).padStart(8, "0");
  }

  function encodePayload(payload) {
    return toBase64Url(JSON.stringify(payload));
  }

  function buildUrl(type, payload) {
    if (!allowedTypes.has(type)) throw new Error("Unknown share payload type.");
    const typeCode = typeCodes[type];
    const data = encodePayload(payload);
    if (data.length > maxPayloadLength) throw new Error("Share payload is too large.");
    const checksum = hash(typeCode + "." + version + "." + data);
    return "https://cpi-next.com/" + typePages[type] + "?t=" + typeCode
      + "&v=" + version
      + "&d=" + data
      + "&h=" + checksum;
  }

  function decodeUrl(value = window.location.href) {
    const url = value instanceof URL ? value : new URL(String(value), window.location.href);
    const params = url.searchParams;
    const typeCode = params.get("t") ?? "";
    const type = typeNames[typeCode] ?? "";
    const payloadVersion = Number(params.get("v"));
    const data = params.get("d") ?? "";
    const checksum = params.get("h") ?? "";
    if (!type || payloadVersion !== version || !data || !/^[0-9a-f]{8}$/i.test(checksum)) {
      throw new Error("Invalid share URL.");
    }
    if (data.length > maxPayloadLength || hash(typeCode + "." + payloadVersion + "." + data) !== checksum.toLowerCase()) {
      throw new Error("Share URL validation failed.");
    }
    let payload;
    try {
      payload = JSON.parse(fromBase64Url(data));
    } catch (_error) {
      throw new Error("Invalid share payload.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Invalid share payload.");
    }
    return { type, version: payloadVersion, payload };
  }

  window.cpiSharePayload = Object.freeze({
    version,
    buildUrl,
    decodeUrl,
    history: Object.freeze({
      limit: historyLimit,
      encodeEntry: encodeHistoryEntry,
      decodeEntry: decodeHistoryEntry,
      encodeGrowthCard: encodeHistoryGrowthCard,
      decodeGrowthCard: decodeHistoryGrowthCard,
    }),
  });
})();
