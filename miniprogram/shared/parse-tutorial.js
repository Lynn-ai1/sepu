/* Paste-text recognition for the 15 locked adjustment sliders.
 * Mainland 「清晰度」 is definition (台灣畫質). Taiwan 「清晰度」 is sharpness.
 * A tutorial that also says 锐度/銳度/锐化/銳化 keeps 清晰度 on definition.
 * Omitted sliders become 0 for preview, and are listed as not provided.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SepuParse = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CN_ONLY = {
    鲜明度: true,
    高光: true,
    高光部分: true,
    锐度: true,
    锐化: true,
    锐利度: true,
    对比度: true,
    对比: true,
    色温: true,
    色调: true,
    饱和度: true,
    饱和: true,
    阴影: true,
    晕影: true,
    噪点消除: true,
    减少噪点: true,
    黑点: true,
    黑场: true,
    画质: true,
    自然饱和度: true,
    暖调: true,
  };

  const TW_ONLY = {
    增豔: true,
    增艷: true,
    亮部: true,
    亮部細節: true,
    畫質: true,
    暈邊: true,
    雜點消除: true,
    雜訊消除: true,
    色溫: true,
    色溫值: true,
    色調: true,
    飽和度: true,
    飽和: true,
    黑點: true,
    自然飽和度: true,
    自然飽和: true,
    陰影: true,
    暗部: true,
    對比: true,
    對比度: true,
    暗角: true,
  };

  const SHARPNESS_ALIASES = {
    锐度: true,
    銳度: true,
    锐化: true,
    銳化: true,
    锐利度: true,
    銳利度: true,
  };

  function loadSchema() {
    if (typeof globalThis !== "undefined" && globalThis.SEPU_SCHEMA) return globalThis.SEPU_SCHEMA;
    return require("./schema.js");
  }

  function normalizeText(text) {
    return String(text || "")
      .replace(/\uFEFF/g, "")
      .replace(/[０-９]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xff10 + 0x30);
      })
      .replace(/＋/g, "+")
      .replace(/[－−]/g, "-");
  }

  function collectAliases(schema) {
    const list = [];
    schema.parameters.forEach(function (parameter) {
      const names = [parameter.nameZhHant, parameter.nameZhHans].concat(parameter.synonyms || []);
      names.forEach(function (name) {
        if (!name || name.length < 2) return;
        if (!/[\u4e00-\u9fff]/.test(name)) return;
        if (name.indexOf("（") !== -1 || name.indexOf("(") !== -1) return;
        if (name === "清晰度") return;
        list.push({ text: name, id: parameter.id });
      });
    });
    list.push({ text: "清晰度", id: null });
    list.sort(function (a, b) {
      return b.text.length - a.text.length;
    });
    return list;
  }

  function parseNumber(source) {
    const match = /^\s*[:：=]?\s*([+-]?\d+)/.exec(source);
    if (!match) return null;
    const value = Number(match[1]);
    if (!Number.isFinite(value)) return null;
    return { value: value, length: match[0].length };
  }

  function scan(text, aliases) {
    const hits = [];
    const lines = text.split(/\r?\n/);
    lines.forEach(function (line) {
      let index = 0;
      while (index < line.length) {
        let alias = null;
        for (let i = 0; i < aliases.length; i += 1) {
          if (line.indexOf(aliases[i].text, index) === index) {
            alias = aliases[i];
            break;
          }
        }
        if (!alias) {
          index += 1;
          continue;
        }
        const parsed = parseNumber(line.slice(index + alias.text.length));
        if (!parsed) {
          index += alias.text.length;
          continue;
        }
        hits.push({
          id: alias.id,
          alias: alias.text,
          value: parsed.value,
        });
        index += alias.text.length + parsed.length;
      }
    });
    return hits;
  }

  function clarityTarget(hits) {
    let cn = false;
    let tw = false;
    let sharpnessFromAlias = false;
    hits.forEach(function (hit) {
      if (hit.id && CN_ONLY[hit.alias]) cn = true;
      if (hit.id && TW_ONLY[hit.alias]) tw = true;
      if (hit.id === "sharpness" && SHARPNESS_ALIASES[hit.alias]) sharpnessFromAlias = true;
    });
    if (sharpnessFromAlias) return "definition";
    if (cn && !tw) return "definition";
    if (tw && !cn) return "sharpness";
    return null;
  }

  function lastNameToken(line) {
    const skipToken = /调色|調色|参数|參數|电影|電影|适合|適合|质感|質感|具体|具體|教程|街拍|建筑|建築|环境|環境|暖光/;
    const tokens = line.match(/[\u4e00-\u9fff]{2,8}/g) || [];
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      if (skipToken.test(tokens[i])) continue;
      return tokens[i];
    }
    return "";
  }

  function suggestNames(text) {
    const lines = normalizeText(text).split(/\r?\n/).map(function (line) { return line.trim(); });
    let header = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (/调色参|調色參/.test(lines[i])) {
        header = i;
        break;
      }
    }
    if (header < 0) return [];
    const names = [];
    let seen = 0;
    for (let i = header - 1; i >= 0 && seen < 4; i -= 1) {
      const line = lines[i];
      if (!line) continue;
      seen += 1;
      if (line.charAt(0) === "(" || line.charAt(0) === "（") continue;
      const tokens = line.match(/[\u4e00-\u9fff]{2,8}/g) || [];
      tokens.forEach(function (token) {
        if (/调色|調色|参数|參數|电影|電影|适合|適合|质感|質感|具体|具體|教程|街拍|建筑|建築|环境|環境|暖光/.test(token)) return;
        names.push(token);
      });
    }
    return names;
  }

  function extractName(text) {
    const lines = text.split(/\r?\n/).map(function (line) { return line.trim(); });
    let header = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (/调色参|調色參/.test(lines[i])) {
        header = i;
        break;
      }
    }
    if (header > 0) {
      for (let i = header - 1; i >= 0; i -= 1) {
        const line = lines[i];
        if (!line) continue;
        if (line.charAt(0) === "(" || line.charAt(0) === "（") continue;
        const token = lastNameToken(line);
        if (token) return token;
      }
    }
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line || line.charAt(0) === "(" || line.charAt(0) === "（") continue;
      if (/[:：=]?\s*[+-]?\d+\s*$/.test(line)) continue;
      const token = lastNameToken(line);
      if (token) return token;
    }
    return "貼上的配方";
  }

  function parseTutorial(text, schema) {
    const source = normalizeText(text).trim();
    const book = schema || loadSchema();
    if (!source) {
      return { ok: false, reason: "empty", provided: {}, omitted: [], ambiguous: [], rejected: [], values: null };
    }
    const aliases = collectAliases(book);
    const hits = scan(source, aliases);
    const clarity = clarityTarget(hits);
    const provided = {};
    const ambiguous = [];
    const rejected = [];
    hits.forEach(function (hit) {
      let id = hit.id;
      if (hit.alias === "清晰度") {
        id = clarity;
        if (!id) {
          ambiguous.push(hit.alias);
          return;
        }
      }
      if (!id) return;
      if (hit.value < -100 || hit.value > 100) {
        rejected.push({ alias: hit.alias, value: hit.value });
        return;
      }
      provided[id] = hit.value;
    });
    const ids = book.parameters.map(function (parameter) { return parameter.id; });
    if (!Object.keys(provided).length) {
      return {
        ok: false,
        reason: "none",
        name: extractName(source),
        provided: {},
        omitted: ids.slice(),
        ambiguous: ambiguous,
        rejected: rejected,
        values: null,
      };
    }
    const values = {};
    const omitted = [];
    ids.forEach(function (id) {
      if (Object.prototype.hasOwnProperty.call(provided, id)) values[id] = provided[id];
      else {
        values[id] = 0;
        omitted.push(id);
      }
    });
    return {
      ok: true,
      reason: "",
      schemaVersion: "1.0",
      name: extractName(source),
      provided: provided,
      omitted: omitted,
      ambiguous: ambiguous,
      rejected: rejected,
      values: values,
    };
  }

  function describe(result, schema) {
    if (!result || !result.ok) return "這段文字讀不出調整參數，沒有改目前的配方。";
    const book = schema || loadSchema();
    const names = {};
    book.parameters.forEach(function (parameter) {
      names[parameter.id] = parameter.nameZhHant;
    });
    const count = Object.keys(result.provided).length;
    let message = "已讀取「" + result.name + "」。文字裡有 " + count + " 項。";
    if (result.omitted.length) {
      const omittedNames = result.omitted.map(function (id) { return names[id]; });
      message += "未寫到的是" + omittedNames.join("、") + "。這幾項先當作未調整，不是教程寫了 0。";
    }
    if (result.ambiguous.length) {
      message += "「清晰度」沒有採用，因為分不出是清晰度還是畫質。";
    }
    if (result.rejected.length) {
      message += "有數字超出 -100 到 100，那些沒有採用。";
    }
    return message;
  }

  function markOmitted(rows, omittedIds) {
    const set = {};
    (omittedIds || []).forEach(function (id) { set[id] = true; });
    return rows.map(function (row) {
      if (!set[row.id]) return row;
      return Object.assign({}, row, {
        code: "omitted",
        stateLabel: "未提供",
        applied: false,
        why: "貼上的文字沒有寫這一項，預覽先當作未調整。",
      });
    });
  }

  return {
    parseTutorial: parseTutorial,
    describe: describe,
    markOmitted: markOmitted,
    suggestNames: suggestNames,
  };
});
