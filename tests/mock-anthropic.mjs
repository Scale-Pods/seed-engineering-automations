// Stand-in for the Anthropic API. Records every request and can simulate answers, errors and attacks
// depending on a marker in the user's last message, e.g. [[err429]], [[xss]], [[md]], [[ids]], [[slow]], [[big]].
import http from "node:http";
const log = [];
const sse = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/__log") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(log)); }
  if (req.method === "POST" && req.url.startsWith("/__reset")) { log.length = 0; return res.end("ok"); }
  if (!(req.method === "POST" && req.url.startsWith("/v1/messages"))) { res.writeHead(404); return res.end(); }
  let b = "";
  req.on("data", (d) => (b += d));
  req.on("end", async () => {
    const body = JSON.parse(b);
    log.push({ headers: { key: req.headers["x-api-key"] ?? String(req.headers["authorization"] ?? "").replace(/^Bearer /, "") }, body });
    const q = String(body.messages.at(-1)?.content ?? "");
    const err = q.match(/\[\[err(\d{3})\]\]/);
    if (err) {
      res.writeHead(Number(err[1]), { "content-type": "application/json", "retry-after": "0" });
      return res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "simulated " + err[1] } }));
    }
    let chunks = ["Mock answer to: ", q.replace(/\[\[.*?\]\]/g, "").slice(0, 80), ". See [PRJ-2401]."];
    if (q.includes("[[md]]")) chunks = ["**Bold point**\n\n", "- first item [TSK-1001]\n", "- second item\n\n", "1. step one\n2. step two\n\n", "`code`"];
    if (q.includes("[[xss]]")) chunks = ["<script>window.__pwned=1</script> <img src=x onerror=\"window.__pwned=1\"> ", "[click](javascript:window.__pwned=1) <b>raw</b>"];
    if (q.includes("[[ids]]")) chunks = ["Refs: [PRJ-2401] [TSK-1001] [APR-300] [LD-101] [CL-01] [ZZZ-9]"];
    if (q.includes("[[slow]]")) chunks = ["Part one. ", "Part two. ", "Part three. ", "Done."];
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    const big = q.includes("[[big]]");
    sse(res, "message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, usage: { input_tokens: big ? 60000 : 1200, output_tokens: 1 } } });
    sse(res, "content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
    for (const c of chunks) {
      sse(res, "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: c } });
      if (q.includes("[[slow]]")) await wait(900);
    }
    sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
    sse(res, "message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 40 } });
    sse(res, "message_stop", { type: "message_stop" });
    res.end();
  });
}).listen(4010, "127.0.0.1", () => console.log("mock anthropic on 4010"));
