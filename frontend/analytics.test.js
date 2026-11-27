import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalytics } from "./modules/analytics.mjs";
import { dateKey } from "./modules/utils.mjs";

test("analytics aggregates only completed, non-archived task data", () => {
  const today = new Date();
  const tasks = [
    { completed: true, archived: false, completedOn: today },
    { completed: true, archived: true, completedOn: today },
    { completed: false, archived: false, completedOn: today },
    { completed: true, archived: false, completedOn: new Date(2000, 0, 1) }
  ];
  const analytics = createAnalytics({
    getTasks: () => tasks,
    dateKey,
    $: () => null
  });

  const week = analytics.weeklyCounts();
  const month = analytics.monthlyCounts();
  assert.equal(week.length, 7);
  assert.equal(week[6].key, dateKey(today));
  assert.equal(week[6].count, 1);
  assert.equal(month.find(day => day.day === today.getDate()).count, 1);
});

test("analytics charts keep integer axis labels distinct for low task counts", () => {
  function makeCanvas() {
    const axisLabels = [];
    const ctx = {
      scale() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fill() {},
      closePath() {},
      arc() {},
      roundRect() {},
      createLinearGradient() {
        return { addColorStop() {} };
      },
      fillText(text, x, y) {
        if (x < 30 && y < this.canvasHeight - 15) axisLabels.push(String(text));
      }
    };
    ctx.canvasHeight = 180;
    return {
      clientWidth: 320,
      clientHeight: ctx.canvasHeight,
      axisLabels,
      getContext: () => ctx
    };
  }
  const elements = {
    analyticsRate: { textContent: "" },
    analyticsWeek: { textContent: "" },
    analyticsMonth: { textContent: "" },
    weeklyChart: makeCanvas(),
    monthlyChart: makeCanvas(),
    priorityChart: makeCanvas(),
    priorityLegend: { innerHTML: "" }
  };
  const original = {
    document: globalThis.document,
    window: globalThis.window,
    getComputedStyle: globalThis.getComputedStyle
  };
  globalThis.document = { body: {} };
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.getComputedStyle = () => ({
    getPropertyValue: name => ({
      "--muted": "#aaa",
      "--border": "#333",
      "--gold": "#d9bd83",
      "--orange": "#e7ad70",
      "--green": "#83bd97",
      "--chart-gold-rgb": "217,189,131",
      "--text": "#fff"
    })[name] || ""
  });

  try {
    const analytics = createAnalytics({
      getTasks: () => [{
        completed: true,
        archived: false,
        completedOn: new Date(),
        priority: "High"
      }],
      dateKey,
      $: id => elements[id]
    });
    analytics.render();

    assert.deepEqual(elements.weeklyChart.axisLabels, ["1", "0"]);
    assert.deepEqual(elements.monthlyChart.axisLabels, ["1", "0"]);
  } finally {
    if (original.document === undefined) delete globalThis.document;
    else globalThis.document = original.document;
    if (original.window === undefined) delete globalThis.window;
    else globalThis.window = original.window;
    if (original.getComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = original.getComputedStyle;
  }
});
