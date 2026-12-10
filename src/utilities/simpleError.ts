function errMsg(holder: unknown): unknown {
    let message: unknown;
    if (typeof holder === "object" && holder !== null && "data" in holder) {
        const data = holder.data;
        if (typeof data === "object" && data !== null && "err_msg" in data) {
            message = data.err_msg;
        }
    }
    return message;
}

export function errorMessageAsString(e: unknown, defaultMessage = "Request failed.") {
    const response = typeof e === "object" && e !== null && "response" in e ? e.response : undefined;
    const responseMessage = errMsg(response);
    const dataMessage = errMsg(e);
    let message = defaultMessage;
    if (responseMessage) {
        message = String(responseMessage);
    } else if (dataMessage) {
        message = String(dataMessage);
    } else if (response) {
        const status = typeof response === "object" && "status" in response ? response.status : undefined;
        const statusText = typeof response === "object" && "statusText" in response ? response.statusText : "";
        message = `${statusText || "Request failed"} (${status})`;
    } else if (e instanceof Error) {
        message = e.message;
    } else if (typeof e == "string") {
        message = e;
    }
    return message;
}

export function rethrowSimple(e: unknown): never {
    throw Error(errorMessageAsString(e));
}
