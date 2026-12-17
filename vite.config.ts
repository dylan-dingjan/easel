import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/**
 * Gives every production build a unique id in dist/build-id.js. The service
 * worker uses it to name its cache, so a new deploy is picked up as an update.
 */
function buildId(): Plugin {
  return {
    name: "easel-build-id",
    apply: "build",
    closeBundle() {
      const id = `${pkg.version}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      writeFileSync(new URL("./dist/build-id.js", import.meta.url), `self.__BUILD_ID__ = ${JSON.stringify(id)};\n`);
    },
  };
}

/**
 * `@imgly/background-removal` (AGPL-3.0) is an optional dependency. When it is
 * not installed, imports of it resolve to a module that fails at runtime, and
 * the background-removal tool tells the user the package is missing.
 */
function optionalDependencies(): Plugin {
  const optional = ["@imgly/background-removal"];
  const require = createRequire(import.meta.url);
  const missing = optional.filter((name) => {
    try { require.resolve(`${name}/package.json`); return false; } catch { return true; }
  });
  return {
    name: "easel-optional-dependencies",
    enforce: "pre",
    resolveId(id) {
      return missing.includes(id) ? `\0optional:${id}` : null;
    },
    load(id) {
      if (!id.startsWith("\0optional:")) return null;
      const name = id.slice("\0optional:".length);
      return `throw new Error(${JSON.stringify(`${name} is not installed`)});`;
    },
  };
}

export default defineConfig({
  plugins: [optionalDependencies(), react(), tailwindcss(), buildId()],
  resolve: {
    // The editor imports itself with "@/"; see tsconfig.json.
    alias: { "@": fileURLToPath(new URL("./src/editor", import.meta.url)) },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
