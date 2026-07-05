#!/usr/bin/env node
/**
 * Trello MCP Server
 *
 * Provides tools to interact with the Trello REST API, covering boards,
 * lists, cards, labels, and checklists via stdio transport.
 *
 * Required environment variables:
 *   TRELLO_API_KEY   - Your Trello API key (from https://trello.com/app-key)
 *   TRELLO_API_TOKEN - Your Trello user token (generated from the same page)
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerBoardTools } from "./tools/boards.js";
import { registerListTools } from "./tools/lists.js";
import { registerCardTools } from "./tools/cards.js";
import { registerLabelTools } from "./tools/labels.js";
import { registerChecklistTools } from "./tools/checklists.js";
// Validate credentials on startup
const API_KEY = process.env.TRELLO_API_KEY;
const API_TOKEN = process.env.TRELLO_API_TOKEN;
if (!API_KEY || !API_TOKEN) {
    console.error("ERROR: TRELLO_API_KEY and TRELLO_API_TOKEN environment variables are required.\n" +
        "Get them from https://trello.com/app-key");
    process.exit(1);
}
// Create server
const server = new McpServer({
    name: "trello-mcp-server",
    version: "1.0.0",
});
// Register all tool groups
registerBoardTools(server, API_KEY, API_TOKEN);
registerListTools(server, API_KEY, API_TOKEN);
registerCardTools(server, API_KEY, API_TOKEN);
registerLabelTools(server, API_KEY, API_TOKEN);
registerChecklistTools(server, API_KEY, API_TOKEN);
// Connect via stdio
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Trello MCP server running via stdio");
}
main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map