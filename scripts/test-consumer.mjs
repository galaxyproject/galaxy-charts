import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const work = mkdtempSync(path.join(tmpdir(), "galaxy-charts-consumer-"));
const vueVersions = (process.env.CONSUMER_VUE_VERSIONS || "3.5.2 ^3").split(" ").filter(Boolean);
const typescript = process.env.CONSUMER_TYPESCRIPT || "^6";
const failures = [];

function run(command, args, cwd) {
    return execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function check(label, command, args, cwd) {
    const log = path.join(cwd, "check.log");
    try {
        execFileSync("sh", ["-c", `${[command, ...args].join(" ")} > check.log 2>&1`], { cwd });
        console.log(`ok    ${label}`);
    } catch {
        failures.push(label);
        console.log(`FAIL  ${label}\n${readFileSync(log, "utf8").trim()}\n`);
    }
}

function project(name, dependencies, files) {
    const dir = path.join(work, name);
    mkdirSync(dir);
    writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name, private: true, type: "module" }, null, 4));
    run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error", ...dependencies], dir);
    for (const [file, content] of Object.entries(files)) {
        writeFileSync(path.join(dir, file), content);
    }
    return dir;
}

function tsconfig(resolution) {
    const module = resolution === "bundler" ? "esnext" : "nodenext";
    return JSON.stringify({
        compilerOptions: {
            module,
            moduleResolution: resolution,
            target: "es2022",
            lib: ["es2022", "dom"],
            strict: true,
            noEmit: true,
            skipLibCheck: false,
            types: [],
        },
        include: ["*.ts"],
    });
}

const RUNTIME_TS = `import {
    getOptions,
    parametersSchema,
    parseValues,
    selectCase,
    validateValues,
    type ClientType,
    type InputElementType,
    type InputOptionType,
    type InputValuesType,
    type OptionContextType,
    type ValueIssueType,
} from "galaxy-charts/runtime";

const inputs: Array<InputElementType> = [{ name: "count", type: "integer", min: "1" }];
const client: ClientType = { api: async () => [], url: async () => [] };
const context: OptionContextType = { client };
const values: InputValuesType = parseValues(inputs, {});
const issues: Array<ValueIssueType> = validateValues(inputs, values);
const schema: Record<string, unknown> = parametersSchema({ name: "p", settings: inputs, tracks: null });
const unset: InputValuesType = parseValues(null, {});
const options: Promise<Array<InputOptionType>> = getOptions(inputs[0], context);
export { issues, options, schema, selectCase, unset };
`;

const RUNTIME_SMOKE = `import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { getOptions, parametersSchema, parseValues, selectCase, validateValues } from "galaxy-charts/runtime";

const installed = realpathSync(fileURLToPath(import.meta.resolve("galaxy-charts/runtime")));
if (!installed.startsWith(realpathSync(process.cwd()) + "/node_modules/galaxy-charts/")) {
    throw new Error("galaxy-charts resolves outside the consumer project: " + installed);
}
const require = createRequire(import.meta.url);
for (const name of ["vue", "zod"]) {
    let found = true;
    try {
        require.resolve(name);
    } catch {
        found = false;
    }
    if (found) {
        throw new Error(name + " is installed, so the runtime is not tested without it");
    }
}
const inputs = [
    { name: "count", type: "integer", min: "1" },
    {
        name: "mode",
        type: "conditional",
        test_param: { name: "kind", type: "select", value: "a" },
        cases: [{ value: "a", inputs: [] }],
    },
];
const values = parseValues(inputs, {});
if (validateValues(inputs, values).length !== 0) throw new Error("defaults do not conform");
if (validateValues(inputs, { count: 0 })[0]?.code !== "out_of_bounds") throw new Error("bounds not checked");
if (!parametersSchema({ name: "p", settings: inputs }).properties) throw new Error("no schema");
if (selectCase(inputs[1])?.value !== "a") throw new Error("no case");
const options = await getOptions({ name: "s", type: "select", data: [{ label: "A", value: "a" }] }, {
    client: { api: async () => [], url: async () => [] },
});
if (options.length !== 1) throw new Error("no options");
`;

const MAIN_TS = `import { createApp } from "vue";
import {
    GalaxyApi,
    GalaxyCharts,
    getOptions,
    optionValue,
    useColumnsStore,
    type InputValuesType,
    type PluginIncomingType,
    type TranscriptMessageType,
} from "galaxy-charts";

const incoming: PluginIncomingType = { visualization_config: { dataset_id: "d1" } };
const settings: InputValuesType = {};
const transcripts: Array<TranscriptMessageType> = [];
const app = createApp(GalaxyCharts, { incoming, collapse: false });
export { app, GalaxyApi, getOptions, optionValue, settings, transcripts, useColumnsStore };
`;

const MAIN_SMOKE = `import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
const installed = realpathSync(fileURLToPath(import.meta.resolve("galaxy-charts/runtime")));
if (!installed.startsWith(realpathSync(process.cwd()) + "/node_modules/galaxy-charts/")) {
    throw new Error("galaxy-charts resolves outside the consumer project: " + installed);
}
GlobalRegistrator.register({ url: "http://localhost/" });
globalThis.fetch = async () => new Response("{}", { headers: { "content-type": "application/json" } });
const { createApp, nextTick, version } = await import("vue");
const { GalaxyCharts, GalaxyApi, useColumnsStore } = await import("galaxy-charts");
const incoming = {
    visualization_config: { dataset_id: "d1", settings: {} },
    visualization_plugin: {
        name: "p",
        settings: [
            {
                name: "shape",
                label: "Shape Label",
                type: "select",
                data: [
                    { label: "Circle", value: "circle" },
                    { label: "Square", value: "square" },
                ],
            },
            { name: "title", label: "Title Label", type: "text" },
        ],
    },
};
const element = document.createElement("div");
document.body.appendChild(element);
const app = createApp(GalaxyCharts, { incoming, collapse: false });
app.mount(element);
for (let tick = 0; tick < 5; tick++) await nextTick();
for (const label of ["Shape Label", "Title Label"]) {
    if (!document.body.textContent.includes(label)) throw new Error("form not rendered with Vue " + version);
}
if (typeof GalaxyApi().GET !== "function" || typeof useColumnsStore().fetchColumns !== "function") {
    throw new Error("API helpers missing");
}
app.unmount();
await GlobalRegistrator.unregister();
`;

run("npm", ["pack", "--pack-destination", work, "--loglevel=error"], root);
const tarball = path.join(
    work,
    readdirSync(work).find((file) => file.endsWith(".tgz")),
);
console.log(`packed ${path.basename(tarball)} into ${work}`);

const runtime = project("runtime", [tarball, `typescript@${typescript}`], {
    "index.ts": RUNTIME_TS,
    "smoke.mjs": RUNTIME_SMOKE,
    "tsconfig.bundler.json": tsconfig("bundler"),
    "tsconfig.nodenext.json": tsconfig("nodenext"),
});
check("runtime runs without vue or zod", "node", ["smoke.mjs"], runtime);
check("runtime types, bundler resolution", "npx", ["tsc", "-p", "tsconfig.bundler.json"], runtime);
check("runtime types, nodenext resolution", "npx", ["tsc", "-p", "tsconfig.nodenext.json"], runtime);

for (const vue of vueVersions) {
    const main = project(
        `main-vue-${vue.replace(/\W/g, "")}`,
        [tarball, `vue@${vue}`, `typescript@${typescript}`, "@happy-dom/global-registrator"],
        {
            "index.ts": MAIN_TS,
            "smoke.mjs": MAIN_SMOKE,
            "tsconfig.bundler.json": tsconfig("bundler"),
            "tsconfig.nodenext.json": tsconfig("nodenext"),
        },
    );
    const installed = JSON.parse(run("npm", ["ls", "vue", "--json", "--depth=0"], main)).dependencies.vue.version;
    check(`main entry renders a form with vue ${installed}`, "node", ["smoke.mjs"], main);
    check(`main types with vue ${installed}, bundler resolution`, "npx", ["tsc", "-p", "tsconfig.bundler.json"], main);
    check(
        `main types with vue ${installed}, nodenext resolution`,
        "npx",
        ["tsc", "-p", "tsconfig.nodenext.json"],
        main,
    );
}

if (failures.length) {
    console.log(`\n${failures.length} failed: ${failures.join("; ")}`);
    process.exit(1);
}
