import { defineConfig } from "tsdown";

const isWatch = process.argv.includes("-w") || process.argv.includes("--watch");

export default defineConfig({
	clean: !isWatch,
	entry: ["./src/index.ts"],
	target: "esnext",
	platform: "neutral",
	minify: "dce-only",
	sourcemap: true,
});
