// Istifade: node mcp-call.js <tool_adi> '<json_argumentler>'
// Numune:   node mcp-call.js mobile_list_elements_on_screen '{"device":"Medium_Phone"}'
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const [, , name, rawArgs = "{}"] = process.argv;
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["node_modules/@mobilenext/mobile-mcp/lib/index.js"],
  stderr: "ignore",
  // Butun env deyisenleri servere oturulur (lazim olsa MOBILECLI_PATH de — README-ye bax)
  env: { ...process.env },
});
const client = new Client({ name: "wiki-tester", version: "1.0.0" });
await client.connect(transport);

const res = await client.callTool({ name, arguments: JSON.parse(rawArgs) });
for (const c of res.content ?? []) {
  if (c.type === "text") console.log(c.text);
  else console.log(`[${c.type} ${c.mimeType ?? ""}]`);
}
if (res.isError) process.exitCode = 1;
await client.close();
