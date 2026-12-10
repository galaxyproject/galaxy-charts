/** Checks stored values against the model `parametersSchema` publishes as JSON Schema, so a value the
 * schema accepts is valid and one it refuses is not. Each issue names the value by its path; the
 * published schema at that path states what the input accepts. */
import type { InputElementType } from "../types";
import { levelModel } from "./parametersSchema";

/** One departure, at a dotted path relative to the values that were checked. Branch on `code` and
 * its fields. `message` is the schema library's wording, for people, and may change. */
export type ValueIssueType =
    | { code: "undeclared"; path: string; message: string }
    | { code: "no_case"; path: string; cases: Array<unknown>; message: string }
    | { code: "not_offered"; path: string; offered: Array<unknown>; message: string }
    | { code: "out_of_bounds"; path: string; min?: number; max?: number; message: string }
    | { code: "wrong_shape"; path: string; expected?: string; message: string };

interface IssueType {
    code: string;
    path: Array<PropertyKey>;
    message: string;
    keys?: Array<string>;
    discriminator?: string;
    options?: Array<unknown>;
    errors?: Array<Array<{ values?: Array<unknown> }>>;
    origin?: string;
    minimum?: unknown;
    maximum?: unknown;
    expected?: string;
}

const join = (path: Array<PropertyKey>) => path.map(String).join(".");

function translate(issue: IssueType): Array<ValueIssueType> {
    const path = join(issue.path);
    const message = issue.message;
    switch (issue.code) {
        case "unrecognized_keys":
            return (issue.keys || []).map((key) => ({ code: "undeclared", path: join([...issue.path, key]), message }));
        case "invalid_union":
            return issue.discriminator
                ? [{ code: "no_case", path, cases: (issue.options || []).filter((o) => o !== undefined), message }]
                : [
                      {
                          code: "not_offered",
                          path,
                          offered: (issue.errors || []).flat().flatMap((e) => e.values || []),
                          message,
                      },
                  ];
        case "too_small":
        case "too_big":
            if (issue.origin === "number") {
                const bound =
                    issue.code === "too_small" ? { min: Number(issue.minimum) } : { max: Number(issue.maximum) };
                return [{ code: "out_of_bounds", path, ...bound, message }];
            }
            return [{ code: "wrong_shape", path, message }];
        case "invalid_type":
            return [{ code: "wrong_shape", path, expected: issue.expected, message }];
        default:
            return [{ code: "wrong_shape", path, message }];
    }
}

/** Every way `values` departs from what `inputs` declare; empty when it conforms. A level or value
 * left out is not a departure, nor is null for an input other than a conditional. Throws for a
 * declaration the schema cannot be built from, such as an unknown input type. */
export function validateValues(inputs: Array<InputElementType> | undefined, values: unknown): Array<ValueIssueType> {
    const parsed = levelModel(inputs).optional().safeParse(values);
    return parsed.success ? [] : (parsed.error.issues as Array<IssueType>).flatMap(translate);
}
