import { z } from "zod";
import { trelloRequest, handleApiError, maybeTruncate, ResponseFormat, } from "../client.js";
function formatList(l) {
    return `- **${l.name}** (${l.id}) — pos: ${l.pos}${l.closed ? " [archived]" : ""}`;
}
export function registerListTools(server, apiKey, apiToken) {
    // ── List lists ────────────────────────────────────────────────────────────
    server.registerTool("trello_list_lists", {
        title: "List Trello Lists",
        description: `Get all lists on a Trello board.

Args:
  - board_id (string): The board's ID
  - filter ('all' | 'open' | 'closed'): Which lists to return (default: 'open')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Lists with id, name, position, and archived status.`,
        inputSchema: z.object({
            board_id: z.string().describe("The Trello board ID"),
            filter: z
                .enum(["all", "open", "closed"])
                .default("open")
                .describe("Filter lists by state"),
            response_format: z
                .nativeEnum(ResponseFormat)
                .default(ResponseFormat.MARKDOWN)
                .describe("Output format"),
        }),
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
        },
    }, async ({ board_id, filter, response_format }) => {
        try {
            const lists = await trelloRequest(apiKey, apiToken, "GET", `/boards/${board_id}/lists`, { filter });
            if (!lists.length) {
                return { content: [{ type: "text", text: "No lists found on this board." }] };
            }
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: maybeTruncate(JSON.stringify(lists, null, 2)) }],
                    structuredContent: { lists },
                };
            }
            const lines = [`# Lists on Board (${lists.length})`, "", ...lists.map(formatList)];
            return { content: [{ type: "text", text: lines.join("\n") }] };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Create list ───────────────────────────────────────────────────────────
    server.registerTool("trello_create_list", {
        title: "Create Trello List",
        description: `Create a new list on a Trello board.

Args:
  - board_id (string): The board's ID
  - name (string): Name for the new list
  - pos ('top' | 'bottom' | number): Position of the list (default: 'bottom')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created list's details.`,
        inputSchema: z.object({
            board_id: z.string().describe("The Trello board ID"),
            name: z.string().min(1).max(16384).describe("List name"),
            pos: z
                .union([z.enum(["top", "bottom"]), z.number().positive()])
                .default("bottom")
                .describe("Position: 'top', 'bottom', or a positive number"),
            response_format: z
                .nativeEnum(ResponseFormat)
                .default(ResponseFormat.MARKDOWN)
                .describe("Output format"),
        }),
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: true,
        },
    }, async ({ board_id, name, pos, response_format }) => {
        try {
            const list = await trelloRequest(apiKey, apiToken, "POST", "/lists", {}, {
                idBoard: board_id,
                name,
                pos: String(pos),
            });
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(list, null, 2) }],
                    structuredContent: { list },
                };
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `# List Created\n\n${formatList(list)}`,
                    },
                ],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Update list ───────────────────────────────────────────────────────────
    server.registerTool("trello_update_list", {
        title: "Update Trello List",
        description: `Update a Trello list — rename it, archive/unarchive it, or reposition it.

Args:
  - list_id (string): The list's ID
  - name (string, optional): New name
  - closed (boolean, optional): true to archive, false to unarchive
  - pos ('top' | 'bottom' | number, optional): New position
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Updated list details.`,
        inputSchema: z.object({
            list_id: z.string().describe("The Trello list ID"),
            name: z.string().min(1).max(16384).optional().describe("New list name"),
            closed: z.boolean().optional().describe("Archive (true) or unarchive (false)"),
            pos: z
                .union([z.enum(["top", "bottom"]), z.number().positive()])
                .optional()
                .describe("New position"),
            response_format: z
                .nativeEnum(ResponseFormat)
                .default(ResponseFormat.MARKDOWN)
                .describe("Output format"),
        }),
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
        },
    }, async ({ list_id, name, closed, pos, response_format }) => {
        try {
            const body = {};
            if (name !== undefined)
                body.name = name;
            if (closed !== undefined)
                body.closed = closed;
            if (pos !== undefined)
                body.pos = String(pos);
            const list = await trelloRequest(apiKey, apiToken, "PUT", `/lists/${list_id}`, {}, body);
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(list, null, 2) }],
                    structuredContent: { list },
                };
            }
            return {
                content: [{ type: "text", text: `# List Updated\n\n${formatList(list)}` }],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
}
//# sourceMappingURL=lists.js.map