import { describe, expect, test } from "vitest";
import Ajv2020 from "ajv/dist/2020";
import { parametersSchema } from "./parametersSchema";
import { validateValues } from "./validateValues";
import { parseValues } from "@/utilities/parsePlugin";

const settings = [
    { name: "title", type: "text", label: "Title", help: "Shown above the chart.", value: "Chart" },
    { name: "count", type: "integer", min: "1", max: "10", value: "3" },
    { name: "ratio", type: "float", min: "0" },
    { name: "flag", type: "boolean" },
    {
        name: "shape",
        type: "select",
        value: "circle",
        data: [
            { label: "Circle", value: "circle" },
            { label: "Square", value: "square" },
        ],
    },
    { name: "column", type: "data_column", help: "The values.", is_auto: "true", is_number: "true" },
    { name: "dataset", type: "data", extension: "bed, bigwig" },
    {
        name: "mode",
        type: "conditional",
        test_param: {
            name: "kind",
            label: "Kind",
            help: "How much to configure.",
            type: "select",
            value: "simple",
            data: [
                { label: "Simple", value: "simple" },
                { label: "Advanced", value: "advanced" },
            ],
        },
        cases: [
            { value: "simple", inputs: [] },
            { value: "advanced", inputs: [{ name: "depth", type: "integer", min: "0" }] },
        ],
    },
];

const tracks = [
    { name: "color", type: "color" },
    { name: "notes", type: "textarea" },
];

const schema = parametersSchema({ name: "example", html: "Example", settings, tracks });
const validate = new Ajv2020({ strict: false }).compile(schema);
const valid = (values) => validate(values);

describe("parametersSchema", () => {
    test("is an object per level, like a tool's request schema", () => {
        expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
        expect(schema.title).toBe("Example");
        expect(schema.additionalProperties).toBe(false);
        expect(schema.properties.settings.additionalProperties).toBe(false);
        expect(schema.properties.tracks.items.additionalProperties).toBe(false);
    });

    test("describes each input with its type, label, help, bounds and default", () => {
        const { title, count, flag, column } = schema.properties.settings.properties;
        expect(title).toEqual({
            type: ["string", "null"],
            gx_type: "gx_text",
            title: "Title",
            description: "Shown above the chart.",
            default: "Chart",
        });
        expect(count).toEqual({
            gx_type: "gx_integer",
            default: 3,
            anyOf: [{ type: "integer", minimum: 1, maximum: 10 }, { type: "null" }],
        });
        expect(schema.properties.settings.properties.mode.oneOf[1].properties.depth).toEqual({
            gx_type: "gx_integer",
            anyOf: [{ type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER }, { type: "null" }],
        });
        expect(flag).toEqual({ type: ["boolean", "null"], gx_type: "gx_boolean", default: false });
        expect(column).toMatchObject({ default: "auto" });
        expect(column.description).toMatch(/^The values\. Zero-based column index/);
        expect(column.anyOf[0]).toMatchObject({ type: "string", pattern: "^(auto|\\d+)$" });
        expect(column.anyOf[0].description).toMatch(/^Zero-based column index/);
    });

    test("keeps every annotation a plugin declares, on the node it describes", () => {
        const described = parametersSchema({
            name: "annotated",
            html: "Annotated",
            settings: [
                { name: "a", type: "data", label: "A", help: "Help for a.", extension: "bed", value: undefined },
                { name: "b", type: "data_table", tables: ["fasta_indexes"], label: "B" },
                { name: "c", type: "data_json", url: "entries.json", help: "Help for c." },
                { name: "d", type: "data_column", is_text: "true", is_auto: "false" },
                { name: "e", type: "float", value: "0.5", label: "E" },
            ],
        });
        const { a, b, c, d, e } = described.properties.settings.properties;
        expect(described.title).toBe("Annotated");
        expect(a).toMatchObject({
            gx_type: "gx_data",
            gx_extensions: ["bed"],
            gx_source: { kind: "history_dataset" },
            title: "A",
            description: "Help for a.",
        });
        expect(b).toMatchObject({
            gx_type: "gx_data_table",
            gx_source: { kind: "data_table", tables: ["fasta_indexes"] },
        });
        expect(c).toMatchObject({ gx_type: "gx_data_json", gx_source: { kind: "data_json", url: "entries.json" } });
        expect(d).toMatchObject({ gx_source: { kind: "dataset_column", is_text: true, is_auto: false } });
        expect(d).not.toHaveProperty("default");
        expect(e).toMatchObject({ gx_type: "gx_float", title: "E", default: 0.5 });
        expect(JSON.stringify(described)).not.toMatch(/\$ref|\$defs/);
    });

    test("names a textarea as tools do, a text parameter with an area", () => {
        expect(schema.properties.tracks.items.properties.notes).toEqual({
            type: ["string", "null"],
            gx_type: "gx_text",
            gx_area: true,
        });
    });

    test("prefers a conditional's own label and help over its test parameter's", () => {
        const own = parametersSchema({
            name: "own",
            settings: [{ ...settings.at(-1), label: "Mode", help: "The mode." }],
        }).properties.settings.properties.mode;
        expect(own).toMatchObject({ title: "Mode", description: "The mode." });
    });

    test("lists declared choices with their labels as titles", () => {
        expect(schema.properties.settings.properties.shape).toEqual({
            gx_type: "gx_select",
            default: "circle",
            anyOf: [
                { type: "string", const: "circle", title: "Circle" },
                { type: "string", const: "square", title: "Square" },
                { type: "null" },
            ],
        });
    });

    test("names where runtime choices come from", () => {
        const { column, dataset } = schema.properties.settings.properties;
        expect(column.gx_source).toEqual({ kind: "dataset_column", is_auto: true, is_number: true });
        expect(dataset.gx_source).toEqual({ kind: "history_dataset" });
        expect(dataset.gx_extensions).toEqual(["bed", "bigwig"]);
    });

    test("gives a conditional one branch per case, the declared case's also taking an absent test value", () => {
        const { mode } = schema.properties.settings.properties;
        expect(mode).toMatchObject({ gx_type: "gx_conditional", title: "Kind", description: "How much to configure." });
        expect(mode.oneOf.map((branch) => branch.properties.kind)).toEqual([
            { type: "string", const: "simple", title: "Simple" },
            { type: "string", const: "advanced", title: "Advanced" },
        ]);
        expect(mode.oneOf.map((branch) => branch.additionalProperties)).toEqual([false, false]);
        expect(mode.oneOf.map((branch) => branch.required)).toEqual([undefined, ["kind"]]);
        expect(mode.default).toEqual({ kind: "simple" });
        expect(valid({ settings: { mode: { kind: "advanced", depth: 2 } } })).toBe(true);
        expect(valid({ settings: { mode: { kind: "simple", depth: 2 } } })).toBe(false);
        expect(valid({ settings: { mode: { kind: "other" } } })).toBe(false);
        expect(valid({ settings: { mode: {} } })).toBe(true);
        expect(valid({ settings: { mode: { depth: 2 } } })).toBe(false);
    });

    test("lists a declared case's inputs once, also in a nested conditional", () => {
        const inner = {
            name: "layer",
            type: "conditional",
            test_param: { name: "type", type: "select", value: "dot" },
            cases: [
                { value: "dot", inputs: [{ name: "radius", type: "integer", min: "1" }] },
                { value: "line", inputs: [] },
            ],
        };
        const nested = [
            {
                name: "position",
                type: "conditional",
                test_param: { name: "encoding", type: "select", value: "columns" },
                cases: [
                    { value: "columns", inputs: [inner] },
                    { value: "geometry", inputs: [] },
                ],
            },
        ];
        const built = parametersSchema({ name: "nested", settings: nested });
        expect(JSON.stringify(built).match(/"radius"/g)).toHaveLength(1);
        const check = new Ajv2020({ strict: false }).compile(built);
        const samples = [
            {},
            { position: {} },
            { position: { layer: { radius: 2 } } },
            { position: { encoding: "columns", layer: { type: "dot", radius: 2 } } },
            { position: { layer: { radius: 0 } } },
            { position: { layer: { type: "line", radius: 2 } } },
            { position: { encoding: "geometry", layer: {} } },
            { position: { encoding: "other" } },
        ];
        const agreement = samples.map((values) => [
            check({ settings: values }),
            validateValues(nested, values).length === 0,
        ]);
        expect(agreement.map(([schema]) => schema)).toEqual([true, true, true, true, false, false, false, false]);
        expect(agreement.filter(([schema, issues]) => schema !== issues)).toEqual([]);
    });

    test("keeps a repeated case or a case input named like the test parameter from overlapping", () => {
        const clash = [
            {
                name: "mode",
                type: "conditional",
                test_param: { name: "kind", type: "select", value: "a" },
                cases: [
                    { value: "a", inputs: [{ name: "kind", type: "text" }] },
                    { value: "b", inputs: [] },
                    { value: "b", inputs: [{ name: "extra", type: "text" }] },
                ],
            },
        ];
        const check = new Ajv2020({ strict: false }).compile(parametersSchema({ name: "clash", settings: clash }));
        for (const mode of [{}, { kind: "a" }, { kind: "b" }]) {
            expect(check({ settings: { mode } })).toBe(true);
            expect(validateValues(clash, { mode })).toEqual([]);
        }
        expect(check({ settings: { mode: { kind: "c" } } })).toBe(false);
    });

    test("accepts what parseValues resolves from an empty config", () => {
        const values = JSON.parse(JSON.stringify(parseValues(settings, {})));
        expect(valid({ settings: values })).toBe(true);
    });

    test("agrees with validateValues", () => {
        const samples = [
            { title: "x", count: 5, shape: "square", column: "2" },
            { count: 0 },
            { count: 11 },
            { count: 2.5 },
            { ratio: -1 },
            { shape: "triangle" },
            { column: "Buried" },
            { dataset: { id: "abc", extension: "bed" } },
            { dataset: "abc" },
            { unknown: 1 },
            { mode: { kind: "advanced", depth: -1 } },
            { mode: { kind: "advanced", depth: 1 } },
            { mode: { kind: "other" } },
            { mode: {} },
            { mode: { depth: 2 } },
        ];
        const agreement = samples.map((values) => [
            valid({ settings: values }),
            validateValues(settings, values).length === 0,
        ]);
        expect(agreement.filter(([schema, issues]) => schema !== issues)).toEqual([]);
    });

    test("states the integer range zod enforces, so both refuse the same numbers", () => {
        const numbers = [
            { name: "any", type: "integer" },
            { name: "low", type: "integer", min: "-5" },
            { name: "real", type: "float" },
        ];
        const built = parametersSchema({ name: "numbers", settings: numbers });
        const { any, low, real } = built.properties.settings.properties;
        const safe = Number.MAX_SAFE_INTEGER;
        expect(any.anyOf[0]).toEqual({ type: "integer", minimum: -safe, maximum: safe });
        expect(low.anyOf[0]).toEqual({ type: "integer", minimum: -5, maximum: safe });
        expect(real).toEqual({ type: ["number", "null"], gx_type: "gx_float" });
        const check = new Ajv2020({ strict: false }).compile(built);
        const samples = [
            [{ any: safe }, true],
            [{ any: -safe }, true],
            [{ any: safe + 1 }, false],
            [{ any: -safe - 1 }, false],
            [{ low: -5 }, true],
            [{ low: -6 }, false],
            [{ low: safe + 1 }, false],
            [{ real: 1e300 }, true],
        ];
        for (const [values, accepted] of samples) {
            expect(check({ settings: values })).toBe(accepted);
            expect(validateValues(numbers, values).length === 0).toBe(accepted);
        }
        expect(validateValues(numbers, { any: safe + 1 })).toMatchObject([{ code: "out_of_bounds", max: safe }]);
        expect(validateValues(numbers, { low: -6 })).toMatchObject([{ code: "out_of_bounds", min: -5 }]);
    });

    test("declares both levels, also when a plugin declares no inputs for them, as the editor stores both", () => {
        expect(parametersSchema({ name: "bare", settings: null, tracks: null })).toEqual(
            parametersSchema({ name: "bare" }),
        );
        const check = new Ajv2020({ strict: false }).compile(parametersSchema({ name: "bare" }));
        expect(check({ settings: {}, tracks: [] })).toBe(true);
        expect(check({})).toBe(true);
        expect(check({ settings: { x: 1 } })).toBe(false);
        expect(check({ tracks: [{ x: 1 }] })).toBe(false);
        expect(validateValues(undefined, {})).toEqual([]);
        expect(validateValues(undefined, { x: 1 })).toMatchObject([{ code: "undeclared", path: "x" }]);
    });

    test("types tracks as a list", () => {
        expect(valid({ tracks: [{ color: "#ff0000" }, {}] })).toBe(true);
        expect(valid({ tracks: [{ colour: "#ff0000" }] })).toBe(false);
        expect(valid({ other: [] })).toBe(false);
    });

    test("refuses an input type it does not know", () => {
        expect(() => parametersSchema({ settings: [{ name: "x", type: "setting_type" }] })).toThrow(
            "Unknown input type 'setting_type'.",
        );
    });
});

describe("parametersSchema and validateValues on the same configurations", () => {
    const inputs = [
        ...settings,
        {
            name: "toggle",
            type: "conditional",
            test_param: { name: "on", type: "boolean", value: "false" },
            cases: [
                { value: "true", inputs: [{ name: "size", type: "float" }] },
                { value: "false", inputs: [] },
            ],
        },
        {
            name: "level",
            type: "conditional",
            test_param: {
                name: "n",
                type: "select",
                value: "1",
                data: [
                    { label: "One", value: "1" },
                    { label: "Two", value: "2" },
                ],
            },
            cases: [
                { value: "1", inputs: [] },
                { value: "2", inputs: [{ name: "detail", type: "text" }] },
            ],
        },
    ];
    const check = new Ajv2020({ strict: false }).compile(parametersSchema({ name: "verdicts", settings: inputs }));

    test.each([
        ["nothing set", {}, true],
        ["an unset level", null, false],
        ["an unset integer", { count: null }, true],
        ["an unset text", { title: null }, true],
        ["an unset select", { shape: null }, true],
        ["an unset dataset", { dataset: null }, true],
        ["an unset conditional", { mode: null }, false],
        ["an unset test value", { mode: { kind: null } }, false],
        ["an unset case input", { mode: { kind: "advanced", depth: null } }, true],
        ["an integer in range", { count: 5 }, true],
        ["an integer as text", { count: "5" }, false],
        ["an integer below its minimum", { count: 0 }, false],
        ["a fraction for an integer", { count: 2.5 }, false],
        ["a case input in range", { mode: { kind: "advanced", depth: 1 } }, true],
        ["a case input below its minimum", { mode: { kind: "advanced", depth: -1 } }, false],
        ["a test value in a list", { mode: { kind: ["advanced"] } }, false],
        ["a conditional given as its test value", { mode: "advanced" }, false],
        ["an undeclared case", { mode: { kind: "other" } }, false],
        ["a boolean case label as text", { toggle: { on: "true", size: 2 } }, true],
        ["a boolean case label as a boolean", { toggle: { on: true, size: 2 } }, false],
        ["the other boolean case as a boolean", { toggle: { on: false } }, false],
        ["a number for a boolean case label", { toggle: { on: 1 } }, false],
        ["the default numeric case", { level: {} }, true],
        ["a numeric case label as text", { level: { n: "2", detail: "x" } }, true],
        ["a numeric case label as a number", { level: { n: 2, detail: "x" } }, false],
        ["an undeclared numeric case", { level: { n: "3" } }, false],
    ])("%s", (_, values, accepted) => {
        expect(check({ settings: values })).toBe(accepted);
        expect(validateValues(inputs, values).length === 0).toBe(accepted);
    });
});
