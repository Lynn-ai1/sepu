const test = require("node:test");
const assert = require("node:assert/strict");
const parser = require("../miniprogram/shared/parse-tutorial.js");
const schema = require("../miniprogram/shared/schema.js");

const HARBOR = [
  "iPhone | 电影感调色",
  "复古港风",
  "(适合街拍、老建筑、暖光环境)",
  "调色参数：",
  "曝光：-5",
  "鲜明度：+20",
  "高光：-30",
  "阴影：+15",
  "对比度：+25",
  "亮度：-10",
  "饱和度：+10",
  "色温：+20",
  "色调：+10",
  "锐度：+40",
].join("\n");

function ids(result) {
  return result.omitted.slice().sort();
}

test("復古港風 sample maps mainland names and leaves five sliders unprovided", () => {
  const before = JSON.parse(JSON.stringify(schema.recipes));
  const result = parser.parseTutorial(HARBOR, schema);
  assert.equal(result.ok, true);
  assert.equal(result.schemaVersion, "1.0");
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
  assert.deepEqual(ids(result), ["blackPoint", "definition", "noiseReduction", "vibrance", "vignette"]);
  for (const id of result.omitted) assert.equal(result.values[id], 0);
  assert.equal(Object.prototype.hasOwnProperty.call(result.provided, "definition"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result.provided, "sharpness"), true);
  assert.deepEqual(schema.recipes, before);
  const message = parser.describe(result, schema);
  assert.match(message, /未寫到的是/);
  assert.match(message, /黑點/);
  assert.match(message, /不是教程寫了 0/);
});

test("mainland 清晰度 is definition and never sharpness", () => {
  const paired = parser.parseTutorial("锐度：40\n清晰度：8\n高光：-30", schema);
  assert.equal(paired.ok, true);
  assert.equal(paired.values.sharpness, 40);
  assert.equal(paired.values.definition, 8);
  assert.equal(paired.provided.sharpness, 40);
  assert.equal(paired.provided.definition, 8);

  const traditionalSharp = parser.parseTutorial("銳度：15\n曝光：1", schema);
  assert.equal(traditionalSharp.values.sharpness, 15);
  assert.equal(Object.prototype.hasOwnProperty.call(traditionalSharp.provided, "definition"), false);

  const cnOnly = parser.parseTutorial("高光：-30\n清晰度：37", schema);
  assert.equal(cnOnly.values.definition, 37);
  assert.equal(cnOnly.values.sharpness, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(cnOnly.provided, "sharpness"), false);
  assert.ok(cnOnly.omitted.indexOf("sharpness") !== -1);
});

test("taiwan 清晰度 stays sharpness when the tutorial uses taiwan names", () => {
  const result = parser.parseTutorial("增豔：40\n清晰度：23\n亮部：-20", schema);
  assert.equal(result.values.sharpness, 23);
  assert.equal(result.values.brilliance, 40);
  assert.equal(result.values.highlights, -20);
  assert.equal(Object.prototype.hasOwnProperty.call(result.provided, "definition"), false);
  assert.ok(result.omitted.indexOf("definition") !== -1);
});

test("ambiguous 清晰度 is not applied, and unreadable text does not succeed", () => {
  const mixed = parser.parseTutorial("曝光：-5\n清晰度：23", schema);
  assert.equal(mixed.ok, true);
  assert.equal(Object.prototype.hasOwnProperty.call(mixed.provided, "sharpness"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(mixed.provided, "definition"), false);
  assert.ok(mixed.ambiguous.indexOf("清晰度") !== -1);
  assert.match(parser.describe(mixed, schema), /沒有採用/);

  const alone = parser.parseTutorial("清晰度：23", schema);
  assert.equal(alone.ok, false);
  assert.equal(parser.describe(alone, schema), "這段文字讀不出調整參數，沒有改目前的配方。");
  assert.equal(parser.parseTutorial("   ", schema).ok, false);
  assert.equal(parser.parseTutorial("今天天氣很好", schema).ok, false);
});

test("an explicit zero is provided, and a number outside -100 to 100 is not applied", () => {
  const written = parser.parseTutorial("曝光：0\n黑點：0\n飽和度：10", schema);
  assert.equal(written.provided.exposure, 0);
  assert.equal(written.provided.blackPoint, 0);
  assert.ok(written.omitted.indexOf("exposure") === -1);

  const range = parser.parseTutorial("曝光：150\n亮度：-10", schema);
  assert.equal(range.ok, true);
  assert.equal(Object.prototype.hasOwnProperty.call(range.provided, "exposure"), false);
  assert.equal(range.values.brightness, -10);
  assert.equal(range.rejected.length, 1);
});
