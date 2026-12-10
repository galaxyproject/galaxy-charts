/** Checks stored values against the input contract a plugin declares: the names it declares, what
 * each type stores, the values a select declares, a number's min and max, and the case a
 * conditional's test value selects. This is stricter than reading a config (parseValues keeps
 * whatever it is given) and than the form on load: the form only lets a user pick a declared select
 * value or enter an in-range number, but shows and re-emits a stored value outside those unchanged. */
import { z } from "zod";
import type { InputElementType, InputValuesType } from "../types";
import { selectCase } from "../utilities/parsePlugin";
import { declaredNumber, INPUT_TYPES } from "./inputTypes";

/** One departure, at a dotted path relative to the values that were checked. Branch on `code`: its
 * fields are the contract. `message` is the schema library's wording, for people, and may change. */
export type ValueIssueType =
    | { code: "not_object"; path: string; declared: string[] }
    | { code: "undeclared"; path: string; name: string; declared: string[] }
    | { code: "no_case"; path: string; test: string; cases: string[] }
    | { code: "wrong_shape"; path: string; name: string; message: string; stores: unknown }
    | { code: "not_offered"; path: string; name: string; offered: string[] }
    | { code: "out_of_bounds"; path: string; name: string; min?: number; max?: number };

const isObject = (value: unknown): value is InputValuesType =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const join = (path: string, name: string) => (path ? `${path}.${name}` : name);

function checkValue(input: InputElementType, value: unknown, path: string): Array<ValueIssueType> {
    const stores = INPUT_TYPES[input.type]?.stores;
    if (stores) {
        const parsed = stores.safeParse(value);
        if (!parsed.success) {
            const message = parsed.error.issues[0]?.message ?? "does not match";
            return [{ code: "wrong_shape", path, name: input.name, message, stores: z.toJSONSchema(stores) }];
        }
    }
    const offered = (input.type === "select" ? input.data || [] : []).map((option) => option.value);
    if (offered.length && !offered.includes(value as string)) {
        return [{ code: "not_offered", path, name: input.name, offered }];
    }
    const [min, max] = [declaredNumber(input.min), declaredNumber(input.max)];
    if (typeof value === "number" && ((min !== undefined && value < min) || (max !== undefined && value > max))) {
        return [{ code: "out_of_bounds", path, name: input.name, min, max }];
    }
    return [];
}

/** One object's issues. `discriminator` names the test parameter when the object is a conditional's:
 * declared beside the selected case's inputs, and valid once it selects that case. It holds the case's
 * label as a string, as the form writes it, so any other value selects none. */
function checkLevel(
    inputs: Array<InputElementType>,
    values: unknown,
    path: string,
    discriminator?: string,
): Array<ValueIssueType> {
    if (values === undefined) {
        return [];
    }
    const names = inputs.map((input) => input.name);
    const declared = [...new Set(discriminator ? [discriminator, ...names] : names)].filter(Boolean).sort();
    if (!isObject(values)) {
        return [{ code: "not_object", path, declared }];
    }
    const issues: Array<ValueIssueType> = Object.keys(values)
        .filter((name) => !declared.includes(name))
        .sort()
        .map((name) => ({ code: "undeclared", path: join(path, name), name, declared }));
    for (const input of inputs) {
        const value = values[input.name];
        if (
            !Object.hasOwn(values, input.name) ||
            value === undefined ||
            (value === null && input.type !== "conditional")
        ) {
            continue;
        }
        const here = join(path, input.name);
        if (input.type === "conditional") {
            const testName = input.test_param?.name ?? "";
            if (!isObject(value)) {
                issues.push({ code: "not_object", path: here, declared: [testName].filter(Boolean) });
                continue;
            }
            const testValue = value[testName];
            const validLabel = testValue === undefined || typeof testValue === "string";
            const inputCase = validLabel ? selectCase(input, value) : undefined;
            if (!inputCase) {
                const cases = (input.cases || []).map((c) => c.value);
                issues.push({ code: "no_case", path: join(here, testName), test: testName, cases });
                continue;
            }
            issues.push(...checkLevel(inputCase.inputs || [], value, here, testName));
        } else {
            issues.push(...checkValue(input, value, here));
        }
    }
    return issues;
}

/** Every way `values` departs from the input contract `inputs` declare; empty when it conforms. At
 * each level, undeclared names come first in alphabetical order, then the declared inputs' issues in
 * declaration order, a conditional's in place. A level or value left out is not a departure, nor is
 * null for an input other than a conditional, which the form writes for one left unset. */
export function validateValues(inputs: Array<InputElementType> | undefined, values: unknown): Array<ValueIssueType> {
    return checkLevel(inputs || [], values, "");
}
