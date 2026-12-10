import { describe, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { NInput } from "naive-ui";
import Ajv2020 from "ajv/dist/2020";
import InputConditional from "@/components/inputs/InputConditional.vue";
import InputForm from "@/components/inputs/InputForm.vue";
import { parseValues } from "@/utilities/parsePlugin";
import { INPUT_TYPES } from "./inputTypes";
import { parametersSchema } from "./parametersSchema";
import { validateValues } from "./validateValues";

vi.mock("@/galaxy", async (importOriginal) => ({
    ...(await importOriginal()),
    getOptions: vi.fn(async () => []),
}));

const DECLARES = {
    data: { extension: "tabular" },
    data_column: { is_number: "true" },
    data_json: { url: "entries.json" },
    data_table: { tables: ["fasta_indexes"] },
    float: { min: "1", max: "10" },
    integer: { min: "1", max: "10" },
    select: {
        data: [
            { label: "A", value: "a" },
            { label: "B", value: "b" },
        ],
    },
};

const LEAF_TYPES = Object.keys(INPUT_TYPES).filter((type) => !INPUT_TYPES[type].nests);

const leaf = (type, name = type) => ({ name, type, ...DECLARES[type] });

const checker = (settings) => {
    const check = new Ajv2020({ strict: false }).compile(parametersSchema({ name: "stored", settings }));
    return (values) => ({
        schema: check({ settings: values }),
        validator: validateValues(settings, values).length === 0,
    });
};

describe("parametersSchema and validateValues agree on every input type", () => {
    const candidates = [
        null,
        "",
        "a",
        "c",
        "4",
        "auto",
        "true",
        0,
        4,
        2.5,
        11,
        true,
        false,
        [],
        ["a"],
        {},
        { id: "" },
        { id: "d1" },
        { id: "d1", hid: 2.5 },
        { id: "d1", columns: ["a"], row: ["b"] },
        { id: "d1", columns: "a" },
    ];
    const caseOf = (input) => ({
        name: "mode",
        type: "conditional",
        test_param: { name: "kind", type: "select", value: "on" },
        cases: [{ value: "on", inputs: [input] }],
    });

    test.each(LEAF_TYPES)("%s", (type) => {
        const input = leaf(type);
        const atLevel = checker([input]);
        const inCase = checker([caseOf(input)]);
        const accepted = [];
        for (const value of candidates) {
            const verdict = atLevel({ [input.name]: value });
            expect({ value, ...verdict }).toEqual({ value, schema: verdict.validator, validator: verdict.validator });
            expect(inCase({ mode: { kind: "on", [input.name]: value } })).toEqual(verdict);
            if (verdict.schema && value !== null) {
                accepted.push(value);
            }
        }
        expect(atLevel({ [input.name]: null })).toEqual({ schema: true, validator: true });
        expect(accepted.length).toBeGreaterThan(0);
    });
});

describe("what the form writes conforms to both", () => {
    const settings = [
        ...LEAF_TYPES.map((type) => leaf(type)),
        {
            name: "mode",
            type: "conditional",
            test_param: {
                name: "kind",
                type: "select",
                value: "plain",
                data: [
                    { label: "Plain", value: "plain" },
                    { label: "Detailed", value: "detailed" },
                ],
            },
            cases: [
                { value: "plain", inputs: [] },
                { value: "detailed", inputs: LEAF_TYPES.map((type) => leaf(type, `case_${type}`)) },
            ],
        },
    ];
    const check = checker(settings);

    function emitted(values) {
        const wrapper = mount(InputForm, { props: { datasetId: "", inputs: settings, values } });
        wrapper.findComponent(NInput).vm.$emit("update:value", "edited");
        return wrapper.emitted("update:values").at(-1)[0];
    }

    test("an untouched form, with null for each input left unset", () => {
        const values = emitted(parseValues(settings, {}));
        expect(Object.values(values)).toContain(null);
        expect(check(values)).toEqual({ schema: true, validator: true });
    });

    test("a conditional case switched to, with null for its inputs left unset", async () => {
        const wrapper = mount(InputForm, {
            props: { datasetId: "", inputs: settings, values: parseValues(settings, {}) },
        });
        wrapper.findComponent(InputConditional).vm.currentTestValue = "detailed";
        const mode = wrapper.emitted("update:values").at(-1)[0].mode;
        await wrapper.setProps({ values: { ...wrapper.props("values"), mode } });
        wrapper.findComponent(InputConditional).findComponent(NInput).vm.$emit("update:value", "edited");
        const values = wrapper.emitted("update:values").at(-1)[0];
        expect(values.mode.kind).toBe("detailed");
        expect(Object.values(values.mode)).toContain(null);
        expect(check(values)).toEqual({ schema: true, validator: true });
    });
});
