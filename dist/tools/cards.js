import { z } from "zod";
import { trelloRequest, handleApiError, maybeTruncate, ResponseFormat, } from "../client.js";
function formatCard(c) {
    const lines = [
        `## ${c.name} (${c.id})`,
        `- **List ID**: ${c.idList}`,
        `- **URL**: ${c.shortUrl}`,
    ];
    if (c.desc)
        lines.push(`- **Description**: ${c.desc}`);
    if (c.due)
        lines.push(`- **Due**: ${c.due}${c.dueComplete ? " ✅" : ""}`);
    if (c.labels.length) {
        lines.push(`- **Labels**: ${c.labels.map((l) => `${l.name} (${l.color})`).join(", ")}`);
    }
    if (c.closed)
        lines.push(`- **Archived**: true`);
    return lines.join("\n");
}
export function registerCardTools(server, apiKey, apiToken) {
    // ── List cards ────────────────────────────────────────────────────────────
    server.registerTool("trello_list_cards", {
        title: "List Trello Cards",
        description: `List cards on a board or in a specific list.

Provide either board_id or list_id (list_id takes precedence).

Args:
  - board_id (string, optional): Get cards from all lists on this board
  - list_id (string, optional): Get cards from this specific list only
  - filter ('all' | 'open' | 'closed'): Which cards to return (default: 'open')
  - limit (number): Max cards to return, 1-1000 (default: 50)
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Cards with id, name, description, due date, labels.`,
        inputSchema: z.object({
            board_id: z.string().optional().describe("Board ID (use if listing all board cards)"),
            list_id: z.string().optional().describe("List ID (use to narrow to one list)"),
            filter: z.enum(["all", "open", "closed"]).default("open").describe("Card filter"),
            limit: z.number().int().min(1).max(1000).default(50).describe("Max results"),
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
    }, async ({ board_id, list_id, filter, limit, response_format }) => {
        try {
            if (!board_id && !list_id) {
                return {
                    content: [
                        { type: "text", text: "Error: Provide either board_id or list_id." },
                    ],
                };
            }
            const path = list_id
                ? `/lists/${list_id}/cards`
                : `/boards/${board_id}/cards`;
            const cards = await trelloRequest(apiKey, apiToken, "GET", path, { filter, limit });
            if (!cards.length) {
                return { content: [{ type: "text", text: "No cards found." }] };
            }
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: maybeTruncate(JSON.stringify(cards, null, 2)) }],
                    structuredContent: { cards, count: cards.length },
                };
            }
            const lines = [`# Cards (${cards.length})`, ""];
            for (const c of cards) {
                lines.push(formatCard(c));
                lines.push("");
            }
            return { content: [{ type: "text", text: maybeTruncate(lines.join("\n")) }] };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Get card ──────────────────────────────────────────────────────────────
    server.registerTool("trello_get_card", {
        title: "Get Trello Card",
        description: `Get full details of a specific Trello card, including checklists and attachments.

Args:
  - card_id (string): The card's ID
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Full card details including description, due date, labels, checklists.`,
        inputSchema: z.object({
            card_id: z.string().describe("The Trello card ID"),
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
    }, async ({ card_id, response_format }) => {
        try {
            const card = await trelloRequest(apiKey, apiToken, "GET", `/cards/${card_id}`, { checklists: "all", attachments: "true" });
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(card, null, 2) }],
                    structuredContent: { card },
                };
            }
            return { content: [{ type: "text", text: formatCard(card) }] };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Create card ───────────────────────────────────────────────────────────
    server.registerTool("trello_create_card", {
        title: "Create Trello Card",
        description: `Create a new card on a Trello list.

Args:
  - list_id (string): ID of the list to add the card to
  - name (string): Card title
  - desc (string, optional): Card description (supports Markdown)
  - due (string, optional): Due date as ISO 8601 string (e.g. "2025-12-31T23:59:00.000Z")
  - label_ids (string[], optional): Array of label IDs to assign
  - pos ('top' | 'bottom' | number): Position in list (default: 'bottom')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created card's details.`,
        inputSchema: z.object({
            list_id: z.string().describe("List ID to add the card to"),
            name: z.string().min(1).max(16384).describe("Card title"),
            desc: z.string().optional().describe("Card description (Markdown supported)"),
            due: z
                .string()
                .optional()
                .describe("Due date as ISO 8601 string, e.g. '2025-12-31T23:59:00.000Z'"),
            label_ids: z
                .array(z.string())
                .optional()
                .describe("Label IDs to assign to the card"),
            pos: z
                .union([z.enum(["top", "bottom"]), z.number().positive()])
                .default("bottom")
                .describe("Position in list"),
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
    }, async ({ list_id, name, desc, due, label_ids, pos, response_format }) => {
        try {
            const body = {
                idList: list_id,
                name,
                pos: String(pos),
            };
            if (desc)
                body.desc = desc;
            if (due)
                body.due = due;
            if (label_ids?.length)
                body.idLabels = label_ids.join(",");
            const card = await trelloRequest(apiKey, apiToken, "POST", "/cards", {}, body);
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(card, null, 2) }],
                    structuredContent: { card },
                };
            }
            return {
                content: [{ type: "text", text: `# Card Created\n\n${formatCard(card)}` }],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Update card ───────────────────────────────────────────────────────────
    server.registerTool("trello_update_card", {
        title: "Update Trello Card",
        description: `Update a Trello card. Supports renaming, changing description, moving to another list, setting due dates, and archiving.

Args:
  - card_id (string): The card's ID
  - name (string, optional): New card title
  - desc (string, optional): New description
  - list_id (string, optional): Move card to this list
  - due (string | null, optional): New due date (ISO 8601) or null to remove
  - due_complete (boolean, optional): Mark due date as complete/incomplete
  - closed (boolean, optional): true to archive, false to unarchive
  - pos ('top' | 'bottom' | number, optional): New position
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Updated card details.`,
        inputSchema: z.object({
            card_id: z.string().describe("The Trello card ID"),
            name: z.string().min(1).max(16384).optional().describe("New card title"),
            desc: z.string().optional().describe("New description"),
            list_id: z.string().optional().describe("Move card to this list ID"),
            due: z.string().nullable().optional().describe("Due date (ISO 8601) or null to remove"),
            due_complete: z.boolean().optional().describe("Mark due date complete/incomplete"),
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
    }, async ({ card_id, name, desc, list_id, due, due_complete, closed, pos, response_format }) => {
        try {
            const body = {};
            if (name !== undefined)
                body.name = name;
            if (desc !== undefined)
                body.desc = desc;
            if (list_id !== undefined)
                body.idList = list_id;
            if (due !== undefined)
                body.due = due;
            if (due_complete !== undefined)
                body.dueComplete = due_complete;
            if (closed !== undefined)
                body.closed = closed;
            if (pos !== undefined)
                body.pos = String(pos);
            const card = await trelloRequest(apiKey, apiToken, "PUT", `/cards/${card_id}`, {}, body);
            if (response_format === ResponseFormat.JSON) {
                return {
                    content: [{ type: "text", text: JSON.stringify(card, null, 2) }],
                    structuredContent: { card },
                };
            }
            return {
                content: [{ type: "text", text: `# Card Updated\n\n${formatCard(card)}` }],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
    // ── Delete (archive) card ─────────────────────────────────────────────────
    server.registerTool("trello_delete_card", {
        title: "Delete Trello Card",
        description: `Permanently delete a Trello card. This is irreversible — use trello_update_card with closed=true to archive instead.

Args:
  - card_id (string): The card's ID

Returns: Confirmation of deletion.`,
        inputSchema: z.object({
            card_id: z.string().describe("The Trello card ID to delete"),
        }),
        annotations: {
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true,
        },
    }, async ({ card_id }) => {
        try {
            await trelloRequest(apiKey, apiToken, "DELETE", `/cards/${card_id}`);
            return {
                content: [{ type: "text", text: `Card ${card_id} permanently deleted.` }],
            };
        }
        catch (err) {
            return { content: [{ type: "text", text: handleApiError(err) }] };
        }
    });
}
//# sourceMappingURL=cards.js.map