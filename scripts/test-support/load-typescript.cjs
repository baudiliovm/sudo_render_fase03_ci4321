const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const vm = require("node:vm");
const ts = require("@typescript/typescript6");

// Load test dependencies without changing Node's global module resolution.
const cache = new Map();
function loadTypeScript(filename) {
  const resolved = path.resolve(__dirname, "..", filename);
  if (cache.has(resolved)) return cache.get(resolved).exports;

  const source = fs.readFileSync(resolved, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: resolved,
  });
  const module = { exports: {} };
  cache.set(resolved, module);
  const nativeRequire = createRequire(resolved);
  const localRequire = (specifier) => {
    if (specifier.startsWith(".")) {
      const dependency = path.resolve(path.dirname(resolved), specifier);
      return loadTypeScript(
        dependency.endsWith(".ts") ? dependency : `${dependency}.ts`,
      );
    }
    return nativeRequire(specifier);
  };
  try {
    const execute = vm.runInThisContext(
      `(function (exports, require, module, __filename, __dirname) {\n${compiled.outputText}\n})`,
      { filename: resolved },
    );
    execute(
      module.exports,
      localRequire,
      module,
      resolved,
      path.dirname(resolved),
    );
  } catch (error) {
    cache.delete(resolved);
    throw error;
  }
  return module.exports;
}

module.exports = { loadTypeScript };
