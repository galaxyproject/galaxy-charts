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

const codes = (values, declared = inputs) => validateValues(declared, values).map((issue) => [issue.code, issue.path]);

const plain = (values, declared = inputs) =>
    validateValues(declared, values).map(({ message, ...issue }) => {
        expect(typeof message).toBe("string");
        return issue;
    });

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
        expect(validateValues(inputs, { dataset: null, shape: null, mode: undefined })).toEqual([]);
    });

    test("a level left out is not a departure, whatever it declares", () => {
        expect(validateValues(inputs, undefined)).toEqual([]);
        expect(validateValues(undefined, undefined)).toEqual([]);
        expect(validateValues(null, {})).toEqual([]);
    });
});

describe("departures from the contract, each with a code and the path it is at", () => {
    test("a level or conditional that is not an object", () => {
        for (const values of [null, "x", 0, false, [], [{ id: "d1" }]]) {
            expect(plain(values)).toEqual([{ code: "wrong_shape", path: "", expected: "object" }]);
            expect(plain(values, [])).toEqual([{ code: "wrong_shape", path: "", expected: "object" }]);
        }
        for (const mode of [null, "advanced", ["advanced"]]) {
            expect(plain({ mode })).toEqual([{ code: "wrong_shape", path: "mode", expected: "object" }]);
        }
    });

    test("an undeclared name, including one placed beside its conditional instead of inside it", () => {
        expect(plain({ extra: 1, depth: 2 })).toEqual([
            { code: "undeclared", path: "extra" },
            { code: "undeclared", path: "depth" },
        ]);
    });

    test("any name at a level that declares nothing, as for tracks a plugin does not declare", () => {
        expect(codes({ selection: "chain A", id: "d1" }, [])).toEqual([
            ["undeclared", "selection"],
            ["undeclared", "id"],
        ]);
        expect(codes({ model: 3 }, undefined)).toEqual([["undeclared", "model"]]);
        expect(validateValues([], {})).toEqual([]);
    });

    test("a value of the wrong shape, with the type expected where one is", () => {
        expect(plain({ count: "5" })).toEqual([{ code: "wrong_shape", path: "count", expected: "number" }]);
        expect(plain({ count: 2.5 })).toEqual([{ code: "wrong_shape", path: "count", expected: "integer" }]);
        expect(plain({ title: 5 })).toEqual([{ code: "wrong_shape", path: "title", expected: "string" }]);
        expect(plain({ dataset: "d1" })).toEqual([{ code: "wrong_shape", path: "dataset", expected: "object" }]);
        expect(codes({ column: "Height" })).toEqual([["wrong_shape", "column"]]);
    });

    test("names the expected type as JSON Schema does", () => {
        const table = [{ name: "row", type: "data_table" }];
        const flag = [{ name: "on", type: "boolean" }];
        expect(plain({ row: { id: "r1", columns: "a" } }, table)).toEqual([
            { code: "wrong_shape", path: "row.columns", expected: "array" },
        ]);
        expect(plain({ on: "true" }, flag)).toEqual([{ code: "wrong_shape", path: "on", expected: "boolean" }]);
        const expected = validateValues(inputs, { count: "1", title: 1, dataset: 1, mode: 1 }).map((i) => i.expected);
        expect(expected).toEqual(["string", "number", "object", "object"]);
    });

    test("a field inside a stored entry, at its own path", () => {
        expect(codes({ dataset: { id: "" } })).toEqual([["wrong_shape", "dataset.id"]]);
        expect(plain({ dataset: { name: "reads" } })).toEqual([
            { code: "wrong_shape", path: "dataset.id", expected: "string" },
        ]);
    });

    // Stricter than the form on load: it offers only declared values, but shows a stored one it
    // does not declare unchanged. The contract is the declaration, not what survives the form.
    test("a select value the plugin does not declare, whatever its type", () => {
        for (const shape of ["triangle", 5, true]) {
            expect(plain({ shape })).toEqual([{ code: "not_offered", path: "shape", offered: ["circle", "square"] }]);
        }
    });

    // Likewise: the form clamps a number a user types, but keeps a stored one outside the bounds.
    test("a number outside the declared bounds, with the bound it crosses", () => {
        expect(plain({ count: 0, ratio: -1 })).toEqual([
            { code: "out_of_bounds", path: "count", min: 1 },
            { code: "out_of_bounds", path: "ratio", min: 0 },
        ]);
        expect(plain({ count: 11 })).toEqual([{ code: "out_of_bounds", path: "count", max: 10 }]);
        expect(codes({ count: 10 })).toEqual([]);
    });

    test("a conditional whose test value selects no case, with the cases it can select", () => {
        expect(plain({ mode: { kind: "expert" } })).toEqual([
            { code: "no_case", path: "mode.kind", cases: ["simple", "advanced"] },
        ]);
    });

    test("the test parameter is declared in its conditional's object, whichever case it selects", () => {
        expect(validateValues(inputs, { mode: { kind: "simple" } })).toEqual([]);
        expect(codes({ mode: { kind: "simple", other: 1 } })).toEqual([["undeclared", "mode.other"]]);
        expect(codes({ mode: { kind: "advanced", other: 1 } })).toEqual([["undeclared", "mode.other"]]);
    });

    test("inside the selected case, its own inputs and nothing else", () => {
        expect(codes({ mode: { kind: "advanced", depth: -1 } })).toEqual([["out_of_bounds", "mode.depth"]]);
        expect(codes({ mode: { kind: "simple", depth: 1 } })).toEqual([["undeclared", "mode.depth"]]);
    });

    test("a test value left out selects the default case, a supplied one has to name a case", () => {
        const mode = inputs.find((input) => input.name === "mode");
        expect(codes({ mode: {} })).toEqual([]);
        expect(codes({ mode: { depth: 1 } })).toEqual([["undeclared", "mode.depth"]]);
        expect(codes({ mode: { kind: "advanced", depth: 1 } })).toEqual([]);
        for (const kind of ["expert", null, ["advanced"], { advanced: true }, true, 1]) {
            expect(codes({ mode: { kind, depth: 1 } })).toEqual([["no_case", "mode.kind"]]);
        }
        const undefaulted = [{ ...mode, test_param: { name: "kind", type: "select" } }];
        expect(codes({ mode: {} }, undefaulted)).toEqual([["no_case", "mode.kind"]]);
        expect(codes({ mode: { kind: "advanced" } }, undefaulted)).toEqual([]);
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
        expect(codes({ mode: { on: "true", depth: 1 } }, toggle)).toEqual([]);
        expect(codes({ mode: { on: "false" } }, toggle)).toEqual([]);
        for (const on of [true, false, ["true"], "maybe"]) {
            expect(codes({ mode: { on } }, toggle)).toEqual([["no_case", "mode.on"]]);
        }
    });

    test("a nested conditional is checked inside the case that holds it", () => {
        const nested = [
            {
                name: "outer",
                type: "conditional",
                test_param: { name: "use", type: "select", value: "no" },
                cases: [
                    { value: "no", inputs: [] },
                    {
                        value: "yes",
                        inputs: [
                            {
                                name: "inner",
                                type: "conditional",
                                test_param: { name: "kind", type: "select", value: "a" },
                                cases: [
                                    { value: "a", inputs: [] },
                                    { value: "b", inputs: [{ name: "size", type: "integer", min: "1" }] },
                                ],
                            },
                        ],
                    },
                ],
            },
        ];
        expect(codes({ outer: { use: "yes", inner: { kind: "b", size: 2 } } }, nested)).toEqual([]);
        expect(codes({ outer: { use: "yes", inner: {} } }, nested)).toEqual([]);
        expect(codes({ outer: { use: "yes", inner: { kind: "b", size: 0 } } }, nested)).toEqual([
            ["out_of_bounds", "outer.inner.size"],
        ]);
        expect(codes({ outer: { use: "yes", inner: { kind: "c" } } }, nested)).toEqual([
            ["no_case", "outer.inner.kind"],
        ]);
        expect(codes({ outer: { use: "no", inner: { kind: "a" } } }, nested)).toEqual([["undeclared", "outer.inner"]]);
    });

    test("issues list declared inputs in declaration order, then undeclared names as the values hold them", () => {
        expect(codes({ zeta: 1, alpha: 1, title: 5, count: "5", mode: { kind: "advanced", depth: -1 } })).toEqual([
            ["wrong_shape", "title"],
            ["wrong_shape", "count"],
            ["out_of_bounds", "mode.depth"],
            ["undeclared", "zeta"],
            ["undeclared", "alpha"],
        ]);
    });
});

describe("declarations the contract cannot be built from", () => {
    test("throw rather than report issues", () => {
        expect(() => validateValues([{ name: "x", type: "setting_type" }], {})).toThrow(
            "Unknown input type 'setting_type'.",
        );
        expect(() => validateValues([{ name: "m", type: "conditional", cases: [] }], {})).toThrow(
            "Conditional 'm' has no test parameter.",
        );
        expect(() =>
            validateValues([{ name: "m", type: "conditional", test_param: { name: "k" }, cases: [] }], {}),
        ).toThrow("Conditional 'm' has no cases.");
    });
});
