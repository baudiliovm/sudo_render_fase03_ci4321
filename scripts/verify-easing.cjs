const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { ease, interpolate } = loadTypeScript("../src/particles/easing.ts");

test("nonlinear easing curves preserve endpoints and stay monotone", () => {
  for (const curve of ["linear", "quad-out", "sine-in-out"]) {
    assert.equal(ease(curve, -1), 0);
    assert.equal(ease(curve, 2), 1);
    let previous = 0;
    for (let i = 0; i <= 1000; i++) {
      const value = ease(curve, i / 1000);
      assert.ok(value >= previous && value <= 1);
      previous = value;
    }
  }
  assert.equal(ease("quad-out", 0.5), 0.75);
  assert.ok(Math.abs(ease("sine-in-out", 0.25) - 0.1464466094) < 1e-9);
  assert.notEqual(ease("sine-in-out", 0.25), ease("linear", 0.25));
});

test("growth and fade map normalized age to actual size and opacity", () => {
  assert.equal(interpolate(1, 3.2, 0, "quad-out"), 1);
  assert.equal(interpolate(1, 3.2, 1, "quad-out"), 3.2);
  assert.ok(interpolate(1, 3.2, 0.5, "quad-out") > interpolate(1, 3.2, 0.5));
  assert.equal(interpolate(0.88, 0, 1, "sine-in-out"), 0);
  assert.ok(interpolate(0.88, 0, 0.25, "sine-in-out") > interpolate(0.88, 0, 0.25));
  assert.equal(interpolate(2, 4, 0.5), 3);
});
