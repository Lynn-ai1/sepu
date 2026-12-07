/* Screenshot recognition: OCR text in, then the existing tutorial parser.
 * This file does not map slider names itself and does not call a server.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SepuRecognize = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function loadParser() {
    if (typeof globalThis !== "undefined" && globalThis.SepuParse) return globalThis.SepuParse;
    return require("./parse-tutorial.js");
  }

  function blank(reason, ocrText) {
    return {
      ok: false,
      reason: reason,
      ocrText: ocrText || "",
      name: "",
      provided: {},
      omitted: [],
      ambiguous: [],
      rejected: [],
      values: null,
    };
  }

  function recognizeTutorialText(text, schema) {
    const parser = loadParser();
    const cleaned = String(text || "").replace(/\u0000/g, "").trim();
    if (!cleaned) return blank("unreadable", "");
    const parsed = parser.parseTutorial(cleaned, schema);
    if (!parsed.ok) {
      return Object.assign({}, parsed, { ok: false, reason: "unreadable", ocrText: cleaned, values: null });
    }
    return Object.assign({ ocrText: cleaned }, parsed);
  }

  function providedCount(result) {
    return result && result.provided ? Object.keys(result.provided).length : 0;
  }

  function recognizeFromOcrTexts(texts, schema) {
    const list = [];
    (texts || []).forEach(function (text) {
      list.push(recognizeTutorialText(text, schema));
    });
    const usable = list.filter(function (result) { return result.ok; });
    if (!usable.length) {
      return blank("unreadable", (texts || []).filter(Boolean).join("\n"));
    }
    usable.sort(function (a, b) { return providedCount(b) - providedCount(a); });
    const best = Object.assign({}, usable[0], { values: Object.assign({}, usable[0].values) });
    const parser = loadParser();
    const names = [];
    (texts || []).forEach(function (text) {
      if (parser.suggestNames) parser.suggestNames(text).forEach(function (name) { names.push(name); });
    });
    list.forEach(function (result) {
      if (result.name && result.name !== "貼上的配方") names.push(result.name);
    });
    const suffix = names.filter(function (name) {
      return Array.from(name).length >= 3 && names.some(function (other) {
        return other !== name && other.endsWith(name) && other.length > name.length;
      });
    });
    if (suffix.length) {
      suffix.sort(function (a, b) { return b.length - a.length; });
      best.name = suffix[0];
    } else if (!best.name || best.name === "貼上的配方" || Array.from(best.name).length < 3) {
      let chosen = "";
      names.forEach(function (name) {
        if (Array.from(name).length >= 3 && Array.from(name).length > Array.from(chosen).length) chosen = name;
      });
      if (chosen) best.name = chosen;
    }
    return best;
  }

  function recognizeTutorialImage(image, options) {
    const settings = options || {};
    if (typeof settings.ocr !== "function") return Promise.resolve(blank("unavailable", ""));
    return Promise.resolve()
      .then(function () { return settings.ocr(image); })
      .then(function (raw) {
        const texts = Array.isArray(raw) ? raw : [raw];
        return recognizeFromOcrTexts(texts, settings.schema);
      })
      .catch(function () {
        return blank("unreadable", "");
      });
  }

  return {
    recognizeTutorialText: recognizeTutorialText,
    recognizeFromOcrTexts: recognizeFromOcrTexts,
    recognizeTutorialImage: recognizeTutorialImage,
  };
});
