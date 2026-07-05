/**
 * Shared Trello API client and utilities.
 */
export declare const TRELLO_BASE = "https://api.trello.com/1";
export declare const CHARACTER_LIMIT = 25000;
export declare enum ResponseFormat {
    MARKDOWN = "markdown",
    JSON = "json"
}
/**
 * Make an authenticated request to the Trello REST API.
 */
export declare function trelloRequest<T>(apiKey: string, apiToken: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string, params?: Record<string, unknown>, body?: Record<string, unknown>): Promise<T>;
/**
 * Produce a human-friendly error string from an API failure.
 */
export declare function handleApiError(error: unknown): string;
/**
 * Truncate a JSON string if it exceeds CHARACTER_LIMIT.
 */
export declare function maybeTruncate(text: string): string;
//# sourceMappingURL=client.d.ts.map