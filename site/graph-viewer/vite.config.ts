import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

// Builds one script and one stylesheet with fixed names, which the site build copies to /graph/.
// force-graph, 3d-force-graph, three-render-objects and float-tooltip add their CSS with a <style> tag at run time, which the site's CSP blocks.
// Drop that call; the same CSS is in src/vendor.css.
const noStyleInject = {
  name: "no-style-inject",
  transform(code: string, id: string) {
    if (!/node_modules\/(force-graph|float-tooltip|3d-force-graph|three-render-objects)\//.test(id) || !code.includes("styleInject(css_248z)")) return null;
    return { code: code.replace("styleInject(css_248z);", ""), map: null };
  },
};

// The SQL console runs SQLite in the browser (sql.js); its wasm file is served next to the script.
const sqlWasm = {
  name: "sql-wasm",
  generateBundle(this: { emitFile: (f: { type: "asset"; fileName: string; source: Uint8Array }) => void }) {
    this.emitFile({ type: "asset", fileName: "sql-wasm.wasm", source: readFileSync("node_modules/sql.js/dist/sql-wasm.wasm") });
  },
};

export default defineConfig({
  plugins: [noStyleInject, sqlWasm, react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: "src/main.tsx",
      output: { entryFileNames: "graph-viewer.js", assetFileNames: "graph-viewer[extname]", chunkFileNames: "graph-viewer-[name].js" },
    },
  },
});
