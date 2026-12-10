import type { ClientType } from "@/types";

/** Page size for history dataset options. */
export const HISTORY_LIMIT = 100;

export function historiesGetContents(
    client: ClientType,
    historyId: string,
    query: string = "",
    extension: string = "",
    limit: number = HISTORY_LIMIT,
) {
    const baseFilter = `q=deleted&qv=false&q=history_content_type&qv=dataset&q=visible&qv=true&`;
    const extensionFilter = extension ? `q=extension-in&qv=${encodeURIComponent(extension)}&` : "";
    const nameFilter = query ? `q=name-contains&qv=${encodeURIComponent(query)}&` : "";
    return client.api(
        `api/histories/${historyId}/contents?v=dev&order=hid&${baseFilter}${extensionFilter}${nameFilter}limit=${limit}`,
    );
}
