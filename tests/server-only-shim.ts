import Module from "node:module";

// Next.js provides `server-only` virtually during builds; shim it as a no-op for Node tests.
// Import this file before any module that (transitively) imports `server-only`.
const nodeModule = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = nodeModule._load;
nodeModule._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};
