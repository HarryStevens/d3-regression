import assert from "assert";
import * as d3 from "../src/index.js";

function shuffle(arr){
  var m = arr.length, t, i;
  while (m) {
    i = Math.floor(Math.random() * m--);
    t = arr[m];
    arr[m] = arr[i];
    arr[i] = t;
  }
  return arr;
}


it("linear.domain(domain) sets the domain explicitly", () => {
  const r = d3.regressionLinear().domain([0, 50]);
  assert.deepStrictEqual(r.domain(), [0, 50]);
});

it("linear(data) calculates the slope, y-intercept, and R^2, and returns a line representing the regression", () => {
  const data = [[0, 2], [1, 1], [2, 0]];
  const r = d3.regressionLinear()
    .x(d => d[0])
    .y(d => d[1])(shuffle(data));
  
  assert.deepStrictEqual(r[0].map(d => Math.round(d)), [0, 2]);
  assert.deepStrictEqual(r[1].map(d => Math.round(d) || 0), [2, 0]);
  assert.strictEqual(Math.round(r.a), -1);
  assert.strictEqual(Math.round(r.b), 2);
  assert.strictEqual(r.rSquared, 1);
});

it("linear(data) ignores invalid values before coercion", () => {
  const clean = [[0, 2], [1, 1], [2, 0]],
        dirty = clean.concat([[null, 100], [100, null], [NaN, 100], [100, Infinity]]),
        a = d3.regressionLinear()(clean),
        b = d3.regressionLinear()(dirty);

  assert.deepStrictEqual(b.map(p => p.map(d => d.toFixed(6))), a.map(p => p.map(d => d.toFixed(6))));
  assert.strictEqual(b.a.toFixed(6), a.a.toFixed(6));
  assert.strictEqual(b.b.toFixed(6), a.b.toFixed(6));
  assert.strictEqual(b.rSquared.toFixed(6), a.rSquared.toFixed(6));
});

it("linear(data) preserves the fit across changes in x units", () => {
  for (const k of [1, -1, 2 ** -39, 2 ** -40, 1e-12, 1e-13, 2 ** -600, 2 ** 600]) {
    const data = [[0, 1], [k, 3], [2 * k, 5]];
    for (const order of [data, data.slice().reverse(), [data[1], data[2], data[0]]]) {
      const r = d3.regressionLinear()(order);
      assert.ok(Math.abs(r.a * k - 2) < 1e-12, `slope, k=${k}`);
      assert.ok(Math.abs(r.b - 1) < 1e-12, `intercept, k=${k}`);
      assert.ok(Math.abs(r.predict(3 * k) - 7) < 1e-12, `prediction, k=${k}`);
      assert.ok(Math.abs(r.rSquared - 1) < 1e-12, `R squared, k=${k}`);
    }
  }
});

it("linear(data) retains small predictions near x = 0", () => {
  const tiny = 1e-20;
  for (const data of [[[0, 0], [1, 1]], [[1, 1], [0, 0]]]) {
    const r = d3.regressionLinear().domain([-tiny, tiny])(data);
    assert.strictEqual(r.predict(tiny), tiny);
    assert.strictEqual(r[0][1], -tiny);
    assert.strictEqual(r[1][1], tiny);
  }
});

it("linear(data) preserves the slope at a large representable y offset", () => {
  const offset = 2 ** 52,
        data = [0, 1, 2, 3, 4].map(x => [x, offset + x]);
  for (const order of [data, data.slice().reverse()]) {
    const r = d3.regressionLinear()(order);
    assert.ok(Math.abs(r.a - 1) < 1e-12);
    assert.strictEqual(r.b, offset);
    assert.strictEqual(r.predict(20), offset + 20);
    assert.strictEqual(r.rSquared, 1);
  }
});

it("linear(data) keeps the constant-x mean finite across a wide y range", () => {
  const r = d3.regressionLinear()([[1, 1e308], [1, 0], [1, -1e308]]);
  assert.strictEqual(r.a, 0);
  assert.strictEqual(r.b, 0);
  assert.strictEqual(r.predict(1), 0);
});

it("linear(data) preserves a constant-x fit", () => {
  const r = d3.regressionLinear()([[7, 1], [7, 3], [7, 5]]);
  assert.strictEqual(r.a, 0);
  assert.strictEqual(r.b, 3);
  assert.strictEqual(r.predict(20), 3);
  assert.strictEqual(r.rSquared, 0);
});

it("linear(data) preserves the fit at a large representable x offset", () => {
  const offset = 2 ** 52,
        data = [[offset, 1], [offset + 1, 3], [offset + 2, 5]];
  for (const order of [data, data.slice().reverse(), [data[1], data[2], data[0]]]) {
    const r = d3.regressionLinear().domain([offset - 1, offset + 3])(order);
    assert.ok(Math.abs(r.a - 2) < 1e-12);
    assert.ok(Math.abs(r.predict(offset + 3) - 7) < 1e-12);
    assert.ok(Math.abs(r[0][1] + 1) < 1e-12);
    assert.ok(Math.abs(r[1][1] - 7) < 1e-12);
    assert.ok(Math.abs(r.rSquared - 1) < 1e-12);
  }
});

it("linear(data) matches an ordinary non-perfect OLS fit", () => {
  const r = d3.regressionLinear()([[0, 1], [2, 6], [4, 4], [6, 10]]);
  assert.ok(Math.abs(r.a - 1.25) < 1e-12);
  assert.ok(Math.abs(r.b - 1.5) < 1e-12);
  assert.ok(Math.abs(r.rSquared - (1 - 11.5 / 42.75)) < 1e-12);
});

it("linear(data) can extrapolate when normalized x overflows but the prediction does not", () => {
  const k = 2 ** -600,
        x = 2 ** 700,
        r = d3.regressionLinear()([[0, 0], [k, k], [2 * k, 2 * k]]);
  assert.ok(Math.abs(r.a - 1) < 1e-12);
  assert.ok(Math.abs(r.predict(x) / x - 1) < 1e-12);
});

it("linear(data) handles a finite x span larger than Number.MAX_VALUE", () => {
  const max = Number.MAX_VALUE,
        r = d3.regressionLinear()([[-max, -1], [0, 0], [max, 1]]);
  assert.ok(Math.abs(r.a * max - 1) < 1e-12);
  assert.ok(Math.abs(r.predict(-max) + 1) < 1e-12);
  assert.ok(Math.abs(r.predict(max) - 1) < 1e-12);
});

it("linear(data) preserves the empty and singleton result convention", () => {
  const empty = d3.regressionLinear()([]),
        single = d3.regressionLinear()([[7, 3]]);
  assert.strictEqual(empty.a, 0);
  assert.strictEqual(empty.b, 0);
  assert.ok(Number.isNaN(empty.rSquared));
  assert.ok(Number.isNaN(empty[0][1]));
  assert.ok(Number.isNaN(empty[1][1]));
  assert.strictEqual(single.a, 0);
  assert.strictEqual(single.b, 3);
  assert.strictEqual(single.predict(12), 3);
  assert.ok(Number.isNaN(single.rSquared));
});
