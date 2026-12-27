#!/usr/bin/env node
/**
 * FoolFish Games Official Read-Only MCP Stdio Bridge (com.foolfishgames/games)
 * Zero dependencies (Node.js >= 18). Forwards JSON-RPC 2.0 stdio messages to
 * the public stateless Streamable HTTP MCP endpoint https://foolfishgames.com/mcp.
 */
import readline from "node:readline";

const MCP_ENDPOINT = process.env.FOOLFISH_MCP_URL || "https://foolfishgames.com/mcp";

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;
  try {
    const res = await fetch(MCP_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "User-Agent": "foolfish-games-mcp-stdio/1.0.0",
      },
      body: JSON.stringify(msg),
    });
    if (!hasId || res.status === 202 || res.status === 204) return;
    const text = await res.text();
    if (!text.trim()) return;
    const ctype = res.headers.get("content-type") || "";
    if (ctype.includes("text/event-stream")) {
      for (const rawLine of text.split(/\r?\n/)) {
        if (rawLine.startsWith("data:")) {
          const payload = rawLine.slice(5).trim();
          if (payload) process.stdout.write(payload + "\n");
        }
      }
    } else {
      const parsed = JSON.parse(text);
      process.stdout.write(JSON.stringify(parsed) + "\n");
    }
  } catch (err) {
    if (hasId) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          error: { code: -32603, message: `Upstream MCP request failed: ${err?.message || err}` },
        }) + "\n"
      );
    }
  }
}

for await (const line of rl) {
  await handleLine(line);
}
