/** Emits */
export interface EmitUpdateType {
    collapse?: boolean;
    settings?: InputValuesType;
    silent?: boolean;
    tab?: TabType;
    tracks?: Array<InputValuesType>;
    transcripts?: Array<TranscriptMessageType>;
}

/** Transport galaxy-charts sends requests through; supply one to use a connection it does not own. */
export interface ClientType {
    /** A Galaxy API path without a leading slash, e.g. `api/tool_data/hg38`. */
    api(path: string): Promise<unknown>;
    /** A url an input declares. */
    url(target: string): Promise<unknown>;
}

/** Outcome of a save. */
export type SaveResultType = { status: "created" } | { status: "updated" } | { status: "error"; message: string };

export interface EmitSaveType {
    settings?: InputValuesType;
    tracks?: Array<InputValuesType>;
    transcripts?: Array<TranscriptMessageType>;
}

/** Inputs */
export type InputAtomicType = boolean | string | number | null | undefined;

/** One input's value: atomic, or the structured value a resolved option carries. `stores` owns
 * that structure; nothing handling a value interprets it. */
export type InputValueType = InputAtomicType | Record<string, unknown>;

/** One case of a conditional: the test value that selects it and the inputs it adds. */
export interface InputCaseType {
    value: string;
    inputs: Array<InputElementType>;
}

export interface InputElementType {
    cases?: Array<InputCaseType>;
    data?: Array<{ label: string; value: string }>;
    deferred?: boolean | string;
    extension?: string;
    filterable?: boolean | string;
    help?: string;
    is_auto?: string;
    is_text?: string;
    is_number?: string;
    label?: string;
    max?: string;
    min?: string;
    name: string;
    optional?: string;
    rows?: string;
    tables?: Array<string>;
    test_param?: {
        help?: string;
        label?: string;
        name: string;
        type: string;
        data?: Array<{ label: string; value: string }>;
        value?: string;
    };
    type: string;
    url?: string;
    value?: string;
}

export type InputOptionType = {
    disabled?: boolean;
    label: string;
    value: InputValuesType | string | null;
    type?: string;
};

/**
 * Dynamic form values - uses `any` intentionally because:
 * 1. Form values are determined by runtime input configurations
 * 2. Value types depend on input.type which is only known at runtime
 * 3. Values can be primitives, arrays, or nested objects
 */
export type InputValuesType = {
    [key: string]: any;
};

/** Message */
export type MessageType = "info" | "default" | "warning" | "error" | "success" | undefined;

/** Plugin */
export interface PluginConfigType {
    credentials?: RequestCredentials;
    dataset_id?: string;
    dataset_url?: string;
    settings?: InputValuesType;
    tracks?: Array<InputValuesType>;
    transcripts?: Array<TranscriptMessageType>;
}

export interface PluginIncomingType {
    root?: string;
    visualization_embedded?: boolean;
    visualization_config?: PluginConfigType;
    visualization_id?: string;
    visualization_plugin?: PluginType;
    visualization_title?: string;
}

export interface PluginType {
    name?: string;
    html?: string | null;
    logo?: string | null;
    description?: string | null;
    specs?: Record<string, string>;
    settings?: Array<InputElementType> | null;
    tracks?: Array<InputElementType> | null;
}

/** Requests */
export type RequestOptionsType = Record<string, unknown>;

/** Generic API response - defaults to `any` for dynamic API responses */
export type ResponseType<T = any> = Promise<{ data: T; response: Response }>;

/** Tabs */
export type TabType = "chat" | "settings" | "tracks";

/** Transcripts */
export type TranscriptContentType = string | { schema: string; payload: unknown };

export interface TranscriptMessageType {
    role: TranscriptRoleType;
    content: TranscriptContentType;
    variant?: TranscriptVariantType;
}

export const TRANSCRIPT_ROLE = {
    ASSISTANT: "assistant",
    SYSTEM: "system",
    USER: "user",
} as const;

export type TranscriptRoleType = (typeof TRANSCRIPT_ROLE)[keyof typeof TRANSCRIPT_ROLE];

export const TRANSCRIPT_VARIANT_ASSISTANT = {
    // present a question to the user
    CONFIRM: "confirm",
    // encodes data not shown to user
    DATA: "data",
} as const;

export const TRANSCRIPT_VARIANT_USER = {
    // user accepts confirmation
    ACCEPT: "accept",
    // info only shown to user
    INFO: "info",
    // user rejects confirmation
    REJECT: "reject",
    // user requests stop
    STOP: "stop",
} as const;

export const TRANSCRIPT_VARIANT = { ...TRANSCRIPT_VARIANT_ASSISTANT, ...TRANSCRIPT_VARIANT_USER };

export type TranscriptVariantType = (typeof TRANSCRIPT_VARIANT)[keyof typeof TRANSCRIPT_VARIANT];
