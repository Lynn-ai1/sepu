const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const recognize = require("../miniprogram/shared/recognize-screenshot.js");
const schema = require("../miniprogram/shared/schema.js");

const fixtureDir = path.join(__dirname, "fixtures");
const paramsOcr = fs.readFileSync(path.join(fixtureDir, "fugu-gangfeng-ocr.txt"), "utf8");
const titleOcr = fs.readFileSync(path.join(fixtureDir, "fugu-gangfeng-title.txt"), "utf8");

function expectHarbor(result) {
  assert.equal(result.ok, true);
  assert.equal(result.name, "复古港风");
  assert.equal(result.values.exposure, -5);
  assert.equal(result.values.brilliance, 20);
  assert.equal(result.values.highlights, -30);
  assert.equal(result.values.shadows, 15);
  assert.equal(result.values.contrast, 25);
  assert.equal(result.values.brightness, -10);
  assert.equal(result.values.saturation, 10);
  assert.equal(result.values.warmth, 20);
  assert.equal(result.values.tint, 10);
  assert.equal(result.values.sharpness, 40);
  assert.deepEqual(result.omitted.slice().sort(), [
    "blackPoint",
    "definition",
    "noiseReduction",
    "vibrance",
    "vignette",
  ]);
  for (const id of result.omitted) assert.equal(result.values[id], 0);
  assert.equal(result.values === null, false);
}

test("screenshot OCR fixture from the 复古港风 note parses through the text parser", () => {
  // fugu-gangfeng-ocr.txt is Tesseract chi_sim output from a contrast-stretched crop of that note.
  const result = recognize.recognizeFromOcrTexts([titleOcr, paramsOcr], schema);
  expectHarbor(result);
  assert.equal(Object.prototype.hasOwnProperty.call(result.provided, "sharpness"), true);
  assert.equal(Object.prototype.hasOwnProperty.call(result.provided, "definition"), false);
});

test("unreadable screenshot text does not succeed or invent a demo recipe", () => {
  const before = JSON.parse(JSON.stringify(schema.recipes));
  return recognize.recognizeTutorialImage("not-a-real-image", {
    schema: schema,
    ocr: function () { return "   "; },
  }).then(function (empty) {
    assert.equal(empty.ok, false);
    assert.equal(empty.reason, "unreadable");
    assert.equal(empty.values, null);
    return recognize.recognizeTutorialImage("not-a-real-image", {
      schema: schema,
      ocr: function () { return "今天天氣很好，沒有參數"; },
    });
  }).then(function (garbage) {
    assert.equal(garbage.ok, false);
    assert.equal(garbage.values, null);
    return recognize.recognizeTutorialImage("not-a-real-image", {
      schema: schema,
      ocr: function () { throw new Error("ocr failed"); },
    });
  }).then(function (thrown) {
    assert.equal(thrown.ok, false);
    assert.equal(thrown.values, null);
    assert.deepEqual(schema.recipes, before);
  });
});

test("missing OCR engine is reported instead of applying a recipe", () => {
  return recognize.recognizeTutorialImage("image", { schema: schema }).then(function (result) {
    assert.equal(result.ok, false);
    assert.equal(result.reason, "unavailable");
    assert.equal(result.values, null);
  });
});
