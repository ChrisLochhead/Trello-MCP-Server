import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  trelloRequest,
  handleApiError,
  maybeTruncate,
  ResponseFormat,
} from "../client.js";

const LABEL_COLORS = [
  "yellow", "purple", "blue", "red", "green", "orange",
  "black", "sky", "pink", "lime", "null",
] as const;

interface TrelloLabel {
  id: string;
  name: string;
  color: string | null;
  idBoard: string;
}

function formatLabel(l: TrelloLabel): string {
  return `- **${l.name || "(no name)"}** (${l.id}) — color: ${l.color ?? "none"}`;
}

export function registerLabelTools(
  server: McpServer,
  apiKey: string,
  apiToken: string
): void {
  // ── List labels ───────────────────────────────────────────────────────────
  server.registerTool(
    "trello_list_labels",
    {
      title: "List Trello Labels",
      description: `Get all labels defined on a Trello board.

Args:
  - board_id (string): The board's ID
  - limit (number): Max labels to return, 1-1000 (default: 50)
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: Labels with id, name, and color.`,
      inputSchema: z.object({
        board_id: z.string().describe("The Trello board ID"),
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
    },
    async ({ board_id, limit, response_format }) => {
      try {
        const labels = await trelloRequest<TrelloLabel[]>(
          apiKey,
          apiToken,
          "GET",
          `/boards/${board_id}/labels`,
          { limit }
        );

        if (!labels.length) {
          return { content: [{ type: "text", text: "No labels found on this board." }] };
        }

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: maybeTruncate(JSON.stringify(labels, null, 2)) }],
            structuredContent: { labels },
          };
        }

        const lines = [`# Labels (${labels.length})`, "", ...labels.map(formatLabel)];
        return { content: [{ type: "text", text: lines.join("\n") }] };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Create label ──────────────────────────────────────────────────────────
  server.registerTool(
    "trello_create_label",
    {
      title: "Create Trello Label",
      description: `Create a new label on a Trello board.

Args:
  - board_id (string): The board's ID
  - name (string): Label name (can be empty string)
  - color (string): Label color — one of: yellow, purple, blue, red, green, orange, black, sky, pink, lime, or null (no color)
  - response_format ('markdown' | 'json'): Output format (default: 'markdown')

Returns: The created label.`,
      inputSchema: z.object({
        board_id: z.string().describe("The Trello board ID"),
        name: z.string().max(16384).default("").describe("Label name"),
        color: z
          .enum(LABEL_COLORS)
          .describe("Label color (use 'null' for no color)"),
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
    async ({ board_id, name, color, response_format }) => {
      try {
        const label = await trelloRequest<TrelloLabel>(
          apiKey,
          apiToken,
          "POST",
          "/labels",
          {},
          { idBoard: board_id, name, color: color === "null" ? null : color }
        );

        if (response_format === ResponseFormat.JSON) {
          return {
            content: [{ type: "text", text: JSON.stringify(label, null, 2) }],
            structuredContent: { label },
          };
        }

        return {
          content: [{ type: "text", text: `# Label Created\n\n${formatLabel(label)}` }],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Add label to card ─────────────────────────────────────────────────────
  server.registerTool(
    "trello_add_label_to_card",
    {
      title: "Add Label to Trello Card",
      description: `Add an existing label to a Trello card.

Args:
  - card_id (string): The card's ID
  - label_id (string): The label's ID (get IDs with trello_list_labels)

Returns: Confirmation message.`,
      inputSchema: z.object({
        card_id: z.string().describe("The Trello card ID"),
        label_id: z.string().describe("The label ID to add"),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ card_id, label_id }) => {
      try {
        await trelloRequest<unknown>(
          apiKey,
          apiToken,
          "POST",
          `/cards/${card_id}/idLabels`,
          {},
          { value: label_id }
        );
        return {
          content: [{ type: "text", text: `Label ${label_id} added to card ${card_id}.` }],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );

  // ── Remove label from card ────────────────────────────────────────────────
  server.registerTool(
    "trello_remove_label_from_card",
    {
      title: "Remove Label from Trello Card",
      description: `Remove a label from a Trello card.

Args:
  - card_id (string): The card's ID
  - label_id (string): The label ID to remove

Returns: Confirmation message.`,
      inputSchema: z.object({
        card_id: z.string().describe("The Trello card ID"),
        label_id: z.string().describe("The label ID to remove"),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ card_id, label_id }) => {
      try {
        await trelloRequest<unknown>(
          apiKey,
          apiToken,
          "DELETE",
          `/cards/${card_id}/idLabels/${label_id}`
        );
        return {
          content: [{ type: "text", text: `Label ${label_id} removed from card ${card_id}.` }],
        };
      } catch (err) {
        return { content: [{ type: "text", text: handleApiError(err) }] };
      }
    }
  );
}
