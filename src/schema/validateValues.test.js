import { describe, expect, test } from "vitest";
import { validateValues } from "./validateValues";
import { parseValues } from "@/utilities/parsePlugin";

const inputs = [
    { name: "title", type: "text" },
    { name: "count", type: "integer", min: "1", max: "10" },
    { name: "ratio", type: "float", min: "0" },
    {
        name: "shape",
        type: "select",
        data: [
            { label: "Circle", value: "circle" },
            { label: "Square", value: "square" },
        ],
    },
    { name: "column", type: "data_column" },
    { name: "dataset", type: "data" },
    {
        name: "mode",
        type: "conditional",
        test_param: { name: "kind", type: "select", value: "simple" },
        cases: [
            { value: "simple", inputs: [] },
            { value: "advanced", inputs: [{ name: "depth", type: "integer", min: "0" }] },
        ],
    },
];

const codes = (values) => validateValues(inputs, values).map((issue) => [issue.code, issue.path]);

describe("a config within the declared input contract", () => {
    test("a config in the stored form, using only declared values, has no issues", () => {
        const values = {
            title: "t",
            count: 3,
            ratio: 0.5,
            shape: "square",
            column: "2",
            dataset: { id: "d1", name: "reads" },
            mode: { kind: "advanced", depth: 4 },
        };
        expect(validateValues(inputs, values)).toEqual([]);
    });

    test("what the parser fills in from the plugin's defaults conforms", () => {
        expect(validateValues(inputs, parseValues(inputs, { count: 2 }))).toEqual([]);
    });

    test("a value left out or null is not a departure", () => {
        expect(validateValues(inputs, { count: null, title: undefined })).toEqual([]);
        expect(validateValues(inputs, { dataset: null, mode: undefined })).toEqual([]);
    });

    test("a level left out is not a departure, whatever it declares", () => {
        expect(validateValues(inputs, undefined)).toEqual([]);
    });

    test("a null level or conditional is not an object", () => {
        expect(validateValues(inputs, null)).toEqual([expect.objectContaining({ code: "not_object", path: "" })]);
        expect(validateValues([], null)).toEqual([{ code: "not_object", path: "", declared: [] }]);
        expect(codes({ mode: null })).toEqual([["not_object", "mode"]]);
    });
});

describe("departures from the contract, each with a code and the path it is at", () => {
    test("a level that is not an object", () => {
        expect(validateValues(inputs, ["x"])).toEqual([
            expect.objectContaining({ code: "not_object", path: "", declared: expect.arrayContaining(["count"]) }),
        ]);
    });

    test("an undeclared name, including one placed beside its conditional instead of inside it", () => {
        expect(codes({ extra: 1, depth: 2 })).toEqual([
            ["undeclared", "depth"],
            ["undeclared", "extra"],
        ]);
    });

    test("any name at a level that declares nothing, as for tracks a plugin does not declare", () => {
        expect(validateValues([], { selection: "chain A", id: "d1" })).toEqual([
            { code: "undeclared", path: "id", name: "id", declared: [] },
            { code: "undeclared", path: "selection", name: "selection", declared: [] },
        ]);
        expect(validateValues(undefined, { model: 3 })).toEqual([
            { code: "undeclared", path: "model", name: "model", declared: [] },
        ]);
        expect(validateValues([], {})).toEqual([]);
        expect(validateValues(undefined, undefined)).toEqual([]);
    });

    test("a level that declares nothing and is not an object", () => {
        for (const values of ["x", 0, 5, false, true, [], [{ id: "d1" }]]) {
            expect(validateValues([], values)).toEqual([{ code: "not_object", path: "", declared: [] }]);
        }
        expect(validateValues(undefined, "x")).toEqual([{ code: "not_object", path: "", declared: [] }]);
    });

    test("a value of the wrong shape, against the schema the type publishes", () => {
        const [issue] = validateValues(inputs, { count: "5" });
        expect(issue).toMatchObject({ code: "wrong_shape", path: "count", name: "count" });
        expect(issue.stores).toMatchObject({ type: "integer" });
        expect(codes({ column: "Height" })).toEqual([["wrong_shape", "column"]]);
        expect(codes({ dataset: "d1" })).toEqual([["wrong_shape", "dataset"]]);
    });

    // Stricter than the form on load: it offers only declared values, but shows a stored one it
    // does not declare unchanged. The contract is the declaration, not what survives the form.
    test("a select value the plugin does not declare", () => {
        expect(validateValues(inputs, { shape: "triangle" })).toEqual([
            { code: "not_offered", path: "shape", name: "shape", offered: ["circle", "square"] },
        ]);
    });

    // Likewise: the form clamps a number a user types, but keeps a stored one outside the bounds.
    test("a number outside the declared bounds", () => {
        expect(codes({ count: 0, ratio: -1 })).toEqual([
            ["out_of_bounds", "count"],
            ["out_of_bounds", "ratio"],
        ]);
        expect(codes({ count: 10 })).toEqual([]);
    });

    test("a conditional whose test value selects no case", () => {
        expect(validateValues(inputs, { mode: { kind: "expert" } })).toEqual([
            { code: "no_case", path: "mode.kind", test: "kind", cases: ["simple", "advanced"] },
        ]);
    });

    test("the test parameter is declared in its conditional's object, whichever case it selects", () => {
        expect(validateValues(inputs, { mode: { kind: "simple" } })).toEqual([]);
        expect(validateValues(inputs, { mode: { kind: "simple", other: 1 } })).toEqual([
            { code: "undeclared", path: "mode.other", name: "other", declared: ["kind"] },
        ]);
        expect(validateValues(inputs, { mode: { kind: "advanced", other: 1 } })).toEqual([
            { code: "undeclared", path: "mode.other", name: "other", declared: ["depth", "kind"] },
        ]);
    });

    test("inside the selected case, its own inputs and nothing else", () => {
        expect(codes({ mode: { kind: "advanced", depth: -1 } })).toEqual([["out_of_bounds", "mode.depth"]]);
        expect(codes({ mode: { kind: "simple", depth: 1 } })).toEqual([["undeclared", "mode.depth"]]);
    });

    test("the test parameter's default selects the case when the config omits it", () => {
        expect(codes({ mode: {} })).toEqual([]);
    });

    test("a conditional that is not an object, before any case is selected", () => {
        const mode = inputs.find((input) => input.name === "mode");
        const undefaulted = [{ ...mode, test_param: { name: "kind", type: "select" } }];
        const issue = [{ code: "not_object", path: "mode", declared: ["kind"] }];
        expect(validateValues(inputs, { mode: "advanced" })).toEqual(issue);
        expect(validateValues(undefaulted, { mode: "advanced" })).toEqual(issue);
        expect(validateValues(undefaulted, { mode: ["advanced"] })).toEqual(issue);
    });

    test("a test value left out falls back to the default, a supplied one has to name a case", () => {
        const mode = inputs.find((input) => input.name === "mode");
        const check = (values, declared = inputs) =>
            validateValues(declared, { mode: values }).map((issue) => [issue.code, issue.path]);
        expect(check({})).toEqual([]);
        expect(check({ depth: 1 })).toEqual([["undeclared", "mode.depth"]]);
        expect(check({ kind: "advanced", depth: 1 })).toEqual([]);
        for (const kind of ["expert", null, ["advanced"], { advanced: true }, true, 1]) {
            expect(check({ kind, depth: 1 })).toEqual([["no_case", "mode.kind"]]);
        }
        const undefaulted = [{ ...mode, test_param: { name: "kind", type: "select" } }];
        expect(check({}, undefaulted)).toEqual([["no_case", "mode.kind"]]);
        expect(check({ kind: "advanced" }, undefaulted)).toEqual([]);
    });

    test("a boolean test parameter selects its case by its label as a string, as the form stores it", () => {
        const toggle = [
            {
                name: "mode",
                type: "conditional",
                test_param: { name: "on", type: "boolean" },
                cases: [
                    { value: "true", inputs: [{ name: "depth", type: "integer" }] },
                    { value: "false", inputs: [] },
                ],
            },
        ];
        const check = (values) => validateValues(toggle, { mode: values }).map((issue) => [issue.code, issue.path]);
        expect(check({ on: "true", depth: 1 })).toEqual([]);
        expect(check({ on: "false" })).toEqual([]);
        expect(check({ on: true, depth: 1 })).toEqual([["no_case", "mode.on"]]);
        expect(check({ on: false })).toEqual([["no_case", "mode.on"]]);
        expect(check({ on: ["true"], depth: 1 })).toEqual([["no_case", "mode.on"]]);
        expect(check({ on: "maybe" })).toEqual([["no_case", "mode.on"]]);
    });

    test("issues list undeclared names alphabetically, then declared inputs in declaration order", () => {
        expect(codes({ zeta: 1, alpha: 1, title: 5, count: "5", mode: { kind: "advanced", depth: -1 } })).toEqual([
            ["undeclared", "alpha"],
            ["undeclared", "zeta"],
            ["wrong_shape", "title"],
            ["wrong_shape", "count"],
            ["out_of_bounds", "mode.depth"],
        ]);
    });
});
