// mobile-mcp serverine qosulur ve onun teqdim etdiyi aletleri (tools) siyahilayir.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["node_modules/@mobilenext/mobile-mcp/lib/index.js"],
  stderr: "ignore",
  env: { ...process.env },
});
const client = new Client({ name: "wiki-tester", version: "1.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
for (const t of tools) {
  console.log(`${t.name}  ->  ${JSON.stringify(Object.keys(t.inputSchema?.properties ?? {}))}`);
}
await client.close();
