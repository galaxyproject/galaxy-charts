import { expect, test } from "vitest";
import { INPUT_TYPES } from "./inputTypes";
import { parametersSchema } from "./parametersSchema";

const choices = (...values) => values.map((value) => ({ label: value.toUpperCase(), value }));

const plugin = {
    name: "representative",
    html: "Representative",
    settings: [
        { name: "flag", type: "boolean", label: "Flag", help: "A switch." },
        { name: "tint", type: "color", value: "#ff0000" },
        { name: "title", type: "text", label: "Title", value: "Chart" },
        { name: "notes", type: "textarea", help: "Free text." },
        { name: "token", type: "hidden" },
        { name: "count", type: "integer", min: "1", max: "10", value: "3" },
        { name: "depth", type: "integer" },
        { name: "ratio", type: "float", min: "0", value: "0.5" },
        { name: "shape", type: "select", value: "circle", data: choices("circle", "square") },
        { name: "column", type: "data_column", is_auto: "true", is_number: "true", help: "The values." },
        { name: "field", type: "data_field", is_text: "true" },
        { name: "dataset", type: "data", extension: "bed, bigwig", label: "Dataset" },
        { name: "row", type: "data_table", tables: "fasta_indexes" },
        { name: "entry", type: "data_json", url: "entries.json" },
        {
            name: "mode",
            type: "conditional",
            help: "How much to configure.",
            test_param: {
                name: "kind",
                label: "Kind",
                type: "select",
                value: "simple",
                data: choices("simple", "advanced"),
            },
            cases: [
                { value: "simple", inputs: [] },
                {
                    value: "advanced",
                    inputs: [
                        { name: "size", type: "integer", min: "0" },
                        {
                            name: "layer",
                            type: "conditional",
                            test_param: { name: "on", type: "boolean", value: "false" },
                            cases: [
                                { value: "true", inputs: [{ name: "radius", type: "float", max: "5" }] },
                                { value: "false", inputs: [] },
                            ],
                        },
                    ],
                },
            ],
        },
        {
            name: "scale",
            type: "conditional",
            test_param: { name: "type", type: "select" },
            cases: [
                { value: "linear", inputs: [] },
                { value: "log", inputs: [{ name: "base", type: "integer", min: "2" }] },
            ],
        },
    ],
    tracks: [
        { name: "color", type: "color" },
        { name: "source", type: "data", extension: "bigwig" },
    ],
};

test("the representative plugin declares every input type", () => {
    const declared = new Set();
    const walk = (inputs) =>
        inputs.forEach((input) => {
            declared.add(input.type);
            (input.cases || []).forEach((inputCase) => walk(inputCase.inputs));
        });
    walk([...plugin.settings, ...plugin.tracks]);
    expect([...declared].sort()).toEqual(Object.keys(INPUT_TYPES).sort());
});

test("the published schema of the representative plugin is unchanged", async () => {
    await expect(`${JSON.stringify(parametersSchema(plugin), null, 4)}\n`).toMatchFileSnapshot(
        "./__snapshots__/parametersSchema.json",
    );
});
