import { build } from "esbuild";

await build({
	entryPoints: ["src/server.ts", "prisma/seed.ts"],
	bundle: true,
	platform: "node",
	format: "esm",
	packages: "external",
	outbase: ".",
	outExtension: { ".js": ".mjs" },
	outdir: "dist",
	logLevel: "info",
});
