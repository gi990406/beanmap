import { defineConfig, mergeConfig } from "vite";
import baseConfig from "./vite.config.js";

export default mergeConfig(
  baseConfig,
  defineConfig({
    server: {
      host: "0.0.0.0",
      proxy: {
        "/api": {
          target: process.env.BEANMAP_API_TARGET ?? "http://api:8787",
          changeOrigin: true,
        },
      },
    },
  }),
);
