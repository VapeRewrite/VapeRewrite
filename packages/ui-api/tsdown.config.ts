import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["./src/index.ts"],
	target: "esnext",
	platform: "neutral",
	minify: "dce-only",
	sourcemap: true,
});
