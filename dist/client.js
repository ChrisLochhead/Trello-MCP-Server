/**
 * Shared Trello API client and utilities.
 */
import axios, { AxiosError } from "axios";
export const TRELLO_BASE = "https://api.trello.com/1";
export const CHARACTER_LIMIT = 25000;
export var ResponseFormat;
(function (ResponseFormat) {
    ResponseFormat["MARKDOWN"] = "markdown";
    ResponseFormat["JSON"] = "json";
})(ResponseFormat || (ResponseFormat = {}));
/**
 * Make an authenticated request to the Trello REST API.
 */
export async function trelloRequest(apiKey, apiToken, method, path, params = {}, body) {
    const url = `${TRELLO_BASE}${path}`;
    const response = await axios({
        method,
        url,
        params: { key: apiKey, token: apiToken, ...params },
        data: body,
        timeout: 30000,
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
        },
    });
    return response.data;
}
/**
 * Produce a human-friendly error string from an API failure.
 */
export function handleApiError(error) {
    if (error instanceof AxiosError) {
        if (error.response) {
            switch (error.response.status) {
                case 400:
                    return `Error: Bad request — ${JSON.stringify(error.response.data)}. Check your parameters.`;
                case 401:
                    return "Error: Unauthorized. Check your TRELLO_API_KEY and TRELLO_API_TOKEN.";
                case 403:
                    return "Error: Forbidden. You don't have permission to access this resource.";
                case 404:
                    return "Error: Resource not found. Check the ID is correct.";
                case 429:
                    return "Error: Rate limit exceeded. Wait a moment before retrying.";
                default:
                    return `Error: Trello API returned status ${error.response.status}: ${JSON.stringify(error.response.data)}`;
            }
        }
        else if (error.code === "ECONNABORTED") {
            return "Error: Request timed out. Please try again.";
        }
    }
    return `Error: ${error instanceof Error ? error.message : String(error)}`;
}
/**
 * Truncate a JSON string if it exceeds CHARACTER_LIMIT.
 */
export function maybeTruncate(text) {
    if (text.length <= CHARACTER_LIMIT)
        return text;
    return (text.slice(0, CHARACTER_LIMIT) +
        `\n\n[Response truncated at ${CHARACTER_LIMIT} characters. Use filters or pagination to narrow results.]`);
}
//# sourceMappingURL=client.js.map