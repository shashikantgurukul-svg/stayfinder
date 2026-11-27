const path = require("node:path");
const { defineConfig } = require("vite");
const react = require("@vitejs/plugin-react");

module.exports = defineConfig({
  root: path.resolve(__dirname, "frontend"),
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:10000",
      "/health": "http://127.0.0.1:10000"
    }
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true
  }
});
