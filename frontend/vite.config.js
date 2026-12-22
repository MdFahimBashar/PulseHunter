import { defineConfig } from "vite";
export default defineConfig({
  base: "/console/",
  build: {
    outDir: "../src/pulsehunter/static/console",
    emptyOutDir: true,
    assetsDir: "assets",
  },
});
