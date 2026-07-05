import { z } from "zod";
import { trelloRequest, handleApiError, maybeTruncate, ResponseFormat, } from "../client.js";
function formatBoard(b) {
    return (`## ${b.name} (${b.id})\n` +
        `- **URL**: ${b.shortUrl}\n` +
        (b.desc ? `- **Description**: ${b.desc}\n` : "") +
        `- **Archived**: ${b.closed}\n`);
}
export function registerBoardTools(server, apiKey, apiToken) {
    // ── List boards ──────────────────────────────────────────────────────────
    server.registerTool("trello_list_boards", {
        title: "List Trello Boards",
        description: `List all Trello boards for the authenticated user.

Returns boards the user is a member of. Use filter to narrow to open or closed boards.

Args:
  - filter ('all' | 'open' | 'closed'): Which boards to return (default: 'open')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: List of boards with id, name, url, description, and archived status.`,
        inputSchema: z.object({
            filter: z
                .enum(["all", "open", "closed"])
                .default("open")
                .describe("Which boards to return"),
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
    }, async ({ filter, response_format }) => {
        try {
            const boards = await trelloRequest(apiKey, apiToken, "GET", "/members/me/boards", { filter });
            if (!boards.length) {
                return { content: [{ type: "text", text: "No boards found." }] };
            }
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: maybeTruncate(JSON.stringify(boards, null, 2)) }],
                    structuredContent: { boards },
                };
            }
            const lines = [`# Trello Boards (${boards.length})`, ""];
            for (const b of boards)
                lines.push(formatBoard(b));
            return { content: [{ type: "text", text: lines.join("\n") }] };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Get board ─────────────────────────────────────────────────────────────
    server.registerTool("trello_get_board", {
        title: "Get Trello Board",
        description: `Get details of a specific Trello board, including its lists.

Args:
  - board_id (string): The board's ID (e.g. "5e9f8f8f8f8f8f8f8f8f8f8f")
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Board details and its lists.`,
        inputSchema: z.object({
            board_id: z.string().describe("The Trello board ID"),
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
    }, async ({ board_id, response_format }) => {
        try {
            const [board, lists] = await Promise.all([
                trelloRequest(apiKey, apiToken, "GET", `/boards/${board_id}`),
                trelloRequest(apiKey, apiToken, "GET", `/boards/${board_id}/lists`, {
                    filter: "open",
                }),
            ]);
            const output = { board, lists };
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: maybeTruncate(JSON.stringify(output, null, 2)) }],
                    structuredContent: output,
                };
            }
            const lines = [
                `# ${board.name}`,
                "",
                `- **ID**: ${board.id}`,
                `- **URL**: ${board.shortUrl}`,
                board.desc ? `- **Description**: ${board.desc}` : null,
                `- **Archived**: ${board.closed}`,
                "",
                `## Lists (${lists.length})`,
                "",
                ...lists.map((l) => `- **${l.name}** (${l.id})`),
            ].filter((l) => l !== null);
            return { content: [{ type: "text", text: lines.join("\n") }] };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Create board ──────────────────────────────────────────────────────────
    server.registerTool("trello_create_board", {
        title: "Create Trello Board",
        description: `Create a new Trello board.

Args:
  - name (string): Name of the new board
  - desc (string, optional): Description
  - default_lists (boolean): Whether to create default lists (To Do, Doing, Done). Default: false.
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created board's details.`,
        inputSchema: z.object({
            name: z.string().min(1).max(16384).describe("Board name"),
            desc: z.string().optional().describe("Board description"),
            default_lists: z
                .boolean()
                .default(false)
                .describe("Create default lists (To Do, Doing, Done)"),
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
    }, async ({ name, desc, default_lists, response_format }) => {
        try {
            const board = await trelloRequest(apiKey, apiToken, "POST", "/boards", {}, {
                name,
                ...(desc ? { desc } : {}),
                defaultLists: default_lists,
            });
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(board, null, 2) }],
                    structuredContent: { board },
                };
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `# Board Created\n\n${formatBoard(board)}`,
                    },
                ],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
}
//# sourceMappingURL=boards.js.map