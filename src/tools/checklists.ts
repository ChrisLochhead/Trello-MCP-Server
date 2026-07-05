import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  trelloRequest,
  handleApiError,
  maybeTruncate,
  ResponseFormat,
} from "../client.js";

interface CheckItem {
  id: string;
  name: string;
  state: "complete" | "incomplete";
  pos: number;
}

interface TrelloChecklist {
  id: string;
  name: string;
  idCard: string;
  idBoard: string;
  pos: number;
  checkItems: CheckItem[];
}

function formatChecklist(cl: TrelloChecklist): string {
  const lines = [
    `### ${cl.name} (${cl.id})`,
    `- **Card ID**: ${cl.idCard}`,
    "",
    ...cl.checkItems.map(
      (item) => `  - [${item.state === "complete" ? "x" : " "}] ${item.name} (${item.id})`
    ),
  ];
  return lines.join("\n");
}

export function registerChecklistTools(
  server: McpServer,
  apiKey: string,
  apiToken: string
): void {
  // ── Get card checklists ───────────────────────────────────────────────────
  server.registerTool(
    "trello_get_card_checklists",
    {
      title: "Get Card Checklists",
      description: `Get all checklists (and their items) on a Trello card.

Args:
  - card_id (string): The card's ID
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Checklists with their check items and completion status.`,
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
    },
    async ({ card_id, response_format }) => {
      try {
        const checklists = await trelloRequest<TrelloChecklist[]>(
          apiKey,
          apiToken,
          "GET",
          `/cards/${card_id}/checklists`
        );

        if (!checklists.length) {
          return { content: [{ type: "text", text: "No checklists on this card." }] };
        }

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: maybeTruncate(JSON.stringify(checklists, null, 2)) }],
            structuredContent: { checklists },
          };
        }

        const lines = [`# Checklists (${checklists.length})`, ""];
        for (const cl of checklists) {
          lines.push(formatChecklist(cl));
          lines.push("");
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Create checklist ──────────────────────────────────────────────────────
  server.registerTool(
    "trello_create_checklist",
    {
      title: "Create Checklist on Card",
      description: `Add a new checklist to a Trello card.

Args:
  - card_id (string): The card's ID
  - name (string): Checklist name
  - pos ('top' | 'bottom' | number): Position (default: 'bottom')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created checklist.`,
      inputSchema: z.object({
        card_id: z.string().describe("The Trello card ID"),
        name: z.string().min(1).max(16384).describe("Checklist name"),
        pos: z
          .union([z.enum(["top", "bottom"]), z.number().positive()])
          .default("bottom")
          .describe("Position"),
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
    },
    async ({ card_id, name, pos, response_format }) => {
      try {
        const checklist = await trelloRequest<TrelloChecklist>(
          apiKey,
          apiToken,
          "POST",
          "/checklists",
          {},
          { idCard: card_id, name, pos: String(pos) }
        );

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: JSON.stringify(checklist, null, 2) }],
            structuredContent: { checklist },
          };
        }

        return {
          content: [{ type: "text", text: `# Checklist Created\n\n${formatChecklist(checklist)}` }],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Add checklist item ────────────────────────────────────────────────────
  server.registerTool(
    "trello_add_checklist_item",
    {
      title: "Add Item to Checklist",
      description: `Add a new item to an existing Trello checklist.

Args:
  - checklist_id (string): The checklist's ID
  - name (string): Item text
  - checked (boolean): Whether the item starts checked (default: false)
  - pos ('top' | 'bottom' | number): Position (default: 'bottom')
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created check item.`,
      inputSchema: z.object({
        checklist_id: z.string().describe("The Trello checklist ID"),
        name: z.string().min(1).max(16384).describe("Item text"),
        checked: z.boolean().default(false).describe("Start item as checked"),
        pos: z
          .union([z.enum(["top", "bottom"]), z.number().positive()])
          .default("bottom")
          .describe("Position"),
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
    },
    async ({ checklist_id, name, checked, pos, response_format }) => {
      try {
        const item = await trelloRequest<CheckItem>(
          apiKey,
          apiToken,
          "POST",
          `/checklists/${checklist_id}/checkItems`,
          {},
          { name, checked, pos: String(pos) }
        );

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: JSON.stringify(item, null, 2) }],
            structuredContent: { item },
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `Item added: [${item.state === "complete" ? "x" : " "}] ${item.name} (${item.id})`,
            },
          ],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Update checklist item ─────────────────────────────────────────────────
  server.registerTool(
    "trello_update_checklist_item",
    {
      title: "Update Checklist Item",
      description: `Update a check item — mark it complete/incomplete or rename it.

Args:
  - card_id (string): The card's ID that owns the checklist
  - checklist_item_id (string): The check item's ID
  - state ('complete' | 'incomplete', optional): New state
  - name (string, optional): New item text
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Updated check item details.`,
      inputSchema: z.object({
        card_id: z.string().describe("The Trello card ID"),
        checklist_item_id: z.string().describe("The check item ID"),
        state: z
          .enum(["complete", "incomplete"])
          .optional()
          .describe("Mark item complete or incomplete"),
        name: z.string().min(1).max(16384).optional().describe("New item text"),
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
    },
    async ({ card_id, checklist_item_id, state, name, response_format }) => {
      try {
        const body: Record<string, unknown> = {};
        if (state !== undefined) body.state = state;
        if (name !== undefined) body.name = name;

        const item = await trelloRequest<CheckItem>(
          apiKey,
          apiToken,
          "PUT",
          `/cards/${card_id}/checkItem/${checklist_item_id}`,
          {},
          body
        );

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: JSON.stringify(item, null, 2) }],
            structuredContent: { item },
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `Item updated: [${item.state === "complete" ? "x" : " "}] ${item.name} (${item.id})`,
            },
          ],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );
}
