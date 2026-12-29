import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Builds one script and one stylesheet with fixed names, which the site build copies to /graph/.
// force-graph and float-tooltip add their CSS with a <style> tag at run time, which the site's CSP blocks.
// Drop that call; the same CSS is in src/vendor.css.
const noStyleInject = {
  name: "no-style-inject",
  transform(code: string, id: string) {
    if (!/node_modules\/(force-graph|float-tooltip)\//.test(id) || !code.includes("styleInject(css_248z)")) return null;
    return { code: code.replace("styleInject(css_248z);", ""), map: null };
  },
};

export default defineConfig({
  plugins: [noStyleInject, react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: "src/main.tsx",
      output: { entryFileNames: "graph-viewer.js", assetFileNames: "graph-viewer[extname]", inlineDynamicImports: true },
    },
  },
});
