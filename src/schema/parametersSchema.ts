/** The configuration contract of a plugin as one Zod model, the single source of both its JSON Schema
 * and its validation. Built like Galaxy's tool `parameter_request_schema`: an object per level,
 * `gx_type` naming each input's type, `gx_extensions` the datatypes a dataset input accepts, and a
 * conditional as a `oneOf` keyed by its test parameter. */
import { z } from "zod";
import type { InputCaseType, InputElementType, PluginType } from "../types";
import { selectCase } from "../utilities/parsePlugin";
import { toBoolean } from "../utilities/toBoolean";
import { declaredDefault, declaredNumber, INPUT_TYPES } from "./inputTypes";

type MetaType = Record<string, unknown>;

function described(meta: MetaType, label?: string, help?: string): MetaType {
    if (label) {
        meta.title = label;
    }
    if (help) {
        meta.description = help;
    }
    return meta;
}

/** A comma-separated extension list as an array. */
function extensions(value: unknown): Array<string> {
    return String(value)
        .split(",")
        .map((extension) => extension.trim())
        .filter(Boolean);
}

/** One input other than a conditional: what its type stores within its declared bounds or choices,
 * or null, which the form writes for an input left unset. */
function inputModel(input: InputElementType): z.ZodType {
    const spec = INPUT_TYPES[input.type];
    if (!spec || spec.nests) {
        throw new Error(`Unknown input type '${input.type}'.`);
    }
    // A textarea is a tool text parameter with `area`, as tools name it.
    const meta: MetaType =
        input.type === "textarea" ? { gx_type: "gx_text", gx_area: true } : { gx_type: `gx_${input.type}` };
    let stores = spec.stores;
    for (const bound of spec.bounds || []) {
        const value = declaredNumber(input[bound as keyof InputElementType]);
        if (value !== undefined) {
            stores = bound === "min" ? (stores as z.ZodNumber).min(value) : (stores as z.ZodNumber).max(value);
        }
    }
    let model: z.ZodType = stores.nullable();
    const options = spec.options;
    if (options?.kind === "declared") {
        const offered = input.data || [];
        if (offered.length) {
            model = z.union([
                ...offered.map((option) => z.literal(option.value).meta({ title: option.label })),
                z.null(),
            ]);
        }
    } else if (options) {
        const source: MetaType = { kind: options.kind };
        for (const key of [options.from, ...(options.filters || [])]) {
            const value = key ? input[key as keyof InputElementType] : undefined;
            if (key === "extension" && value) {
                meta.gx_extensions = extensions(value);
            } else if (key && value !== undefined && value !== null) {
                source[key] = key.startsWith("is_") ? toBoolean(value as string) : value;
            }
        }
        meta.gx_source = source;
    }
    const fallback = declaredDefault(input);
    if (fallback !== undefined && typeof fallback !== "object") {
        meta.default = fallback;
    }
    return model.optional().meta(described(meta, input.label, input.help));
}

/** One branch per case, each fixing the test parameter's value and adding the case's inputs. The
 * branch of the case the declared value selects also accepts the test parameter left out. */
function conditionalModel(input: InputElementType): z.ZodType {
    const test = input.test_param;
    if (!test?.name) {
        throw new Error(`Conditional '${input.name}' has no test parameter.`);
    }
    // selectCase takes the first case with a value, so a repeated value adds no branch.
    const cases = (input.cases || []).filter(
        (inputCase, index, all) => all.findIndex((other) => other.value === inputCase.value) === index,
    );
    if (!cases.length) {
        throw new Error(`Conditional '${input.name}' has no cases.`);
    }
    const titles = new Map((test.data || []).map((option) => [option.value, option.label]));
    const absent = selectCase(input);
    const branches = cases.map((inputCase: InputCaseType) => {
        const title = titles.get(inputCase.value);
        const tag = z.literal(inputCase.value).meta(title ? { title } : {});
        const inputs = (inputCase.inputs || []).filter((caseInput) => caseInput.name !== test.name);
        return z.strictObject({ [test.name]: inputCase === absent ? tag.optional() : tag, ...levelShape(inputs) });
    });
    const meta: MetaType = { gx_type: "gx_conditional" };
    if (test.value !== undefined) {
        meta.default = { [test.name]: test.value };
    }
    const model = z.discriminatedUnion(test.name, branches as [z.ZodObject, ...Array<z.ZodObject>]);
    return model.optional().meta(described(meta, input.label || test.label, input.help || test.help));
}

function levelShape(inputs: Array<InputElementType>): Record<string, z.ZodType> {
    return Object.fromEntries(
        inputs.map((input) => [input.name, input.type === "conditional" ? conditionalModel(input) : inputModel(input)]),
    );
}

/** The model of one level of values, such as the settings or one track. */
export function levelModel(inputs: Array<InputElementType> = []): z.ZodObject {
    return z.strictObject(levelShape(inputs));
}

/** The schema of `{settings, tracks}` for one plugin. A value left out takes its default. */
export function parametersSchema(plugin: PluginType): Record<string, unknown> {
    const shape: Record<string, z.ZodType> = {};
    if (plugin.settings?.length) {
        shape.settings = levelModel(plugin.settings).optional();
    }
    if (plugin.tracks?.length) {
        shape.tracks = z.array(levelModel(plugin.tracks)).optional();
    }
    const model = z.strictObject(shape).meta({ title: plugin.html || plugin.name });
    return z.toJSONSchema(model, {
        io: "input",
        // Drops the bounds zod adds to every integer, which state the safe range rather than a limit.
        override: ({ jsonSchema }) => {
            for (const key of ["minimum", "maximum"] as const) {
                if (Math.abs(Number(jsonSchema[key])) === Number.MAX_SAFE_INTEGER) {
                    delete jsonSchema[key];
                }
            }
        },
    }) as Record<string, unknown>;
}
