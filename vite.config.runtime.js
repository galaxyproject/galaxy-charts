/** The headless entry, built apart from the component library so it carries no Vue. */
import { Extractor, ExtractorConfig } from "@microsoft/api-extractor";
import { rmSync } from "fs";
import { createRequire } from "module";
import path from "path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

const root = import.meta.dirname;
const perFile = path.resolve(root, "dist/galaxy-charts-runtime-types");

// Rolls the per-file declarations up into one file with api-extractor, as the main entry's are.
// The plugin's own rollup names its file after package.json's "types", which is the main entry's.
function rollUpTypes() {
    const config = ExtractorConfig.prepare({
        configObject: {
            projectFolder: root,
            mainEntryPointFilePath: path.join(perFile, "lib/galaxy-charts-runtime.d.ts"),
            compiler: {
                overrideTsconfig: {
                    compilerOptions: {
                        module: "ESNext",
                        moduleResolution: "bundler",
                        target: "ES2022",
                        lib: ["ES2022", "DOM"],
                        strict: true,
                    },
                },
            },
            apiReport: { enabled: false, reportFileName: "<unscopedPackageName>.api.md" },
            docModel: { enabled: false },
            dtsRollup: { enabled: true, publicTrimmedFilePath: path.resolve(root, "dist/galaxy-charts.runtime.d.ts") },
            tsdocMetadata: { enabled: false },
        },
        configObjectFullPath: undefined,
        packageJsonFullPath: path.resolve(root, "package.json"),
    });
    const result = Extractor.invoke(config, {
        localBuild: true,
        showVerboseMessages: false,
        typescriptCompilerFolder: path.dirname(createRequire(import.meta.url).resolve("typescript/package.json")),
    });
    if (!result.succeeded) {
        throw new Error(`Rolling up the runtime declarations failed with ${result.errorCount} errors.`);
    }
    rmSync(perFile, { recursive: true });
}

export default defineConfig({
    build: {
        emptyOutDir: false,
        lib: {
            entry: path.resolve(root, "lib/galaxy-charts-runtime.ts"),
            fileName: "galaxy-charts.runtime",
            formats: ["es"],
        },
        rollupOptions: {
            // Left external so a leak fails loudly at import instead of bundling Vue in silently.
            external: ["vue"],
        },
    },
    plugins: [
        dts({
            outDirs: perFile,
            bundleTypes: false,
            tsconfigPath: path.resolve(root, "tsconfig.json"),
            copyDtsFiles: false,
            include: ["lib/galaxy-charts-runtime.ts", "src/**/*.ts"],
            exclude: ["dist/**/*", "docs/**/*", "node_modules/**/*", "src/**/*.test.*"],
            afterBuild: rollUpTypes,
        }),
    ],
    resolve: { alias: { "@": path.resolve(root, "src") } },
});
