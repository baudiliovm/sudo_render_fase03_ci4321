const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");

// Identity clip matrix: a conservative frustum test must keep edge intersections.
const { extractFrustum, visibleInFrustum } = loadTypeScript(
  "../src/rendering/frustum.ts",
);
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const planes = extractFrustum(identity);
const modelAt = (x, y, z) => {
  const m = [...identity];
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
};
assert.equal(
  visibleInFrustum({ mesh: "box", model: modelAt(0, 0, 0) }, planes),
  true,
);
assert.equal(
  visibleInFrustum({ mesh: "box", model: modelAt(1.4, 0, 0) }, planes),
  true,
);
assert.equal(
  visibleInFrustum({ mesh: "box", model: modelAt(1.6, 0, 0) }, planes),
  false,
);
assert.equal(
  visibleInFrustum({ mesh: "sphere", model: modelAt(1.9, 0, 0) }, planes),
  true,
);
assert.equal(
  visibleInFrustum({ mesh: "cylinder", model: modelAt(0, 0, 1.8) }, planes),
  true,
);
assert.equal(
  visibleInFrustum({ mesh: "box", model: modelAt(0, 0, 3) }, planes),
  false,
);
console.log("OK: conservative frustum culling keeps partially visible meshes.");
