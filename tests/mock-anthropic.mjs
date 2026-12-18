// Stand-in for the Anthropic API so the assistant can be tested without a key.
// POST /v1/messages (streaming) records the request; GET /__last returns it.
import http from "node:http";
let last = null;
let count = 0;
const sse = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/__last") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ count, last })); }
  if (req.method === "POST" && req.url.startsWith("/v1/messages")) {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      last = JSON.parse(b); count++;
      const text = "Mock answer. See [PRJ-2401](/portal/projects/PRJ-2401).";
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      sse(res, "message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: last.model, content: [], stop_reason: null, usage: { input_tokens: 1200, output_tokens: 1 } } });
      sse(res, "content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
      sse(res, "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
      sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
      sse(res, "message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 40 } });
      sse(res, "message_stop", { type: "message_stop" });
      res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(4010, "127.0.0.1", () => console.log("mock anthropic on 4010"));
