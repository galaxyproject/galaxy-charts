/** Checks one level of stored values against the model `parametersSchema` publishes as JSON Schema.
 * Each issue names the value by its path; the published schema at that path states what the input
 * accepts. */
import type { z } from "zod";
import type { InputElementType } from "../types";
import { levelModel } from "./parametersSchema";

/** One departure, at a dotted path relative to the values that were checked. Branch on `code` and
 * its fields. `message` is the schema library's wording, for people, and may change. */
export type ValueIssueType =
    | { code: "undeclared"; path: string; message: string }
    | { code: "no_case"; path: string; cases: Array<string>; message: string }
    | { code: "not_offered"; path: string; offered: Array<string>; message: string }
    | { code: "out_of_bounds"; path: string; min?: number; max?: number; message: string }
    | { code: "wrong_shape"; path: string; expected?: JsonType; message: string };

/** The JSON Schema type names `expected` uses. */
const JSON_TYPES = ["string", "number", "integer", "boolean", "object", "array", "null"] as const;

type JsonType = (typeof JSON_TYPES)[number];

const join = (path: Array<PropertyKey>) => path.map(String).join(".");

const strings = (values: Array<unknown>) => values.filter((value): value is string => typeof value === "string");

function jsonType(expected: string): JsonType | undefined {
    const name = expected === "int" ? "integer" : expected;
    return JSON_TYPES.find((type) => type === name);
}

function translate(issue: z.core.$ZodIssue): Array<ValueIssueType> {
    const path = join(issue.path);
    const message = issue.message;
    switch (issue.code) {
        case "unrecognized_keys":
            return issue.keys.map((key) => ({ code: "undeclared", path: join([...issue.path, key]), message }));
        case "invalid_union":
            return issue.discriminator
                ? [
                      {
                          code: "no_case",
                          path,
                          cases: strings("options" in issue && issue.options ? issue.options : []),
                          message,
                      },
                  ]
                : [
                      {
                          code: "not_offered",
                          path,
                          offered: strings(
                              issue.errors.flat().flatMap((e) => (e.code === "invalid_value" ? e.values : [])),
                          ),
                          message,
                      },
                  ];
        case "too_small":
            return issue.origin === "number" || issue.origin === "int"
                ? [{ code: "out_of_bounds", path, min: Number(issue.minimum), message }]
                : [{ code: "wrong_shape", path, message }];
        case "too_big":
            return issue.origin === "number" || issue.origin === "int"
                ? [{ code: "out_of_bounds", path, max: Number(issue.maximum), message }]
                : [{ code: "wrong_shape", path, message }];
        case "invalid_type": {
            const expected = jsonType(issue.expected);
            return [{ code: "wrong_shape", path, ...(expected ? { expected } : {}), message }];
        }
        default:
            return [{ code: "wrong_shape", path, message }];
    }
}

/** Every way `values` departs from what `inputs` declare; empty when it conforms. A level or value
 * left out is not a departure, nor is null for an input other than a conditional. Throws for a
 * declaration the schema cannot be built from, such as an unknown input type. */
export function validateValues(
    inputs: Array<InputElementType> | null | undefined,
    values: unknown,
): Array<ValueIssueType> {
    const parsed = levelModel(inputs).optional().safeParse(values);
    return parsed.success ? [] : parsed.error.issues.flatMap(translate);
}
