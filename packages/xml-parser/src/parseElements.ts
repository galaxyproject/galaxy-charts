type ParsedDict = { [key: string]: any };
type ParsedList = Array<any>;

/**
 * Converts an XML structure into a plain array
 */
export function parseList(elements: Element): ParsedList {
    const result: ParsedList = [];
    for (const element of Array.from(elements.children)) {
        if (element.children.length > 0) {
            if (element.tagName === element.children[0].tagName) {
                result.push(parseList(element));
            } else {
                result.push(parseDict(element));
            }
        } else if (element.textContent && element.textContent.trim()) {
            result.push(element.textContent.trim());
        }
    }
    return result;
}

/**
 * Converts an XML structure into a plain object
 */
export function parseDict(parentElement: Element): ParsedDict {
    const result: ParsedDict = {};
    for (const attr of Array.from(parentElement.attributes)) {
        result[attr.name] = attr.value;
    }
    for (const element of Array.from(parentElement.children)) {
        if (element.children.length > 0) {
            if (element.tagName === element.children[0].tagName) {
                result[element.tagName] = parseList(element);
            } else {
                result[element.tagName] = parseDict(element);
            }
        } else if (element.attributes.length > 0) {
            const attrObj: { [key: string]: string } = {};
            for (const attr of Array.from(element.attributes)) {
                attrObj[attr.name] = attr.value;
            }
            result[element.tagName] = attrObj;
        } else {
            result[element.tagName] = element.textContent?.trim() || null;
        }
    }
    return result;
}
