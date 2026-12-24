import { defineConfig } from "tsdown";
import solid from "../../solid.ts";

const isWatch = process.argv.includes("-w") || process.argv.includes("--watch");

export default defineConfig({
	clean: !isWatch,
	entry: ["./src/index.ts"],
	target: "esnext",
	platform: "browser",
	minify: "dce-only",
	sourcemap: true,
	css: { minify: true },
	plugins: [solid()],
});
