// Node 22+, dedicated local Chromium started with --remote-debugging-port=9234.
// node tools/audit-catalog.mjs http://127.0.0.1:5186/ 9234 ./audit
import fs from "node:fs";
import path from "node:path";
const [site = "http://127.0.0.1:5186/", port = "9234", dir = "audit"] = process.argv.slice(2);
const endpoint = "http://127.0.0.1:" + port;
const code = fs.readFileSync(new URL("audit-catalog.js", import.meta.url), "utf8").trim();
fs.mkdirSync(dir, { recursive: true });
const version = await fetch(endpoint + "/json/version").then((r) => r.json());
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((ok, fail) => {
  ws.onopen = ok;
  ws.onerror = fail;
});
const pending = new Map();
let n = 0;
ws.onmessage = (e) => {
  const { id, error, result } = JSON.parse(e.data),
    req = pending.get(id);
  if (req) {
    pending.delete(id);
    if (error) req.reject(Error(error.message));
    else req.resolve(result);
  }
};
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    pending.set(++n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
}
const { browserContextId } = await send("Target.createBrowserContext");
try {
  const { targetId } = await send("Target.createTarget", { browserContextId, url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  async function run(expression) {
    const { exceptionDetails, result } = await send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  await send("Page.enable", {}, sessionId);
  await send(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `
  window.auditErrors=[];
  addEventListener("error",e=>auditErrors.push(e.message||e.target.src||e.target.href||"Resource error"),true);
  addEventListener("unhandledrejection",e=>auditErrors.push(String(e.reason)));
 `,
    },
    sessionId,
  );
  await send("Page.navigate", { url: site }, sessionId);
  const ready =
    "typeof sessionReady!=='undefined'&&sessionReady&&typeof startTutorial==='function'&&!document.getElementById('previewStartup')";
  for (let i = 0; i < 200 && !(await run(ready)); i++) await new Promise((r) => setTimeout(r, 100));
  if (!(await run(ready)))
    throw Error("Workspace failed to start: " + (await run("window.auditErrors?.join(', ')")));
  if (process.argv.includes("--smoke")) {
    const smoke = fs.readFileSync(new URL("check-browser.js", import.meta.url), "utf8").trim();
    const reference = fs.readFileSync(new URL("../tests/reference.json", import.meta.url), "utf8").trim();
    console.log(await run("(" + smoke + ")(" + reference + ")"));
  } else if (process.argv.includes("--workspace")) {
    await run("document.querySelector('#welcome [value=explore]')?.click()");
    const tests = fs.readFileSync(new URL("check-workspace.js", import.meta.url), "utf8").trim();
    console.log(await run("(" + tests + ")()"));
  } else {
    const rows = [];
    for (let i = 0; ; i += 10) {
      const r = await run("(" + code + ")(" + i + ",10)");
      rows.push(...r.rows);
      fs.writeFileSync(path.join(dir, i + ".webp"), Buffer.from(r.image, "base64"));
      fs.writeFileSync(path.join(dir, "rows.json"), JSON.stringify(rows));
      console.log(rows.length, r.total);
      if (i + 10 >= r.total) break;
    }
    if (rows.some((r) => r.error)) process.exitCode = 1;
    const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const markup = rows
      .map(
        (r) =>
          `<article><header>${r.n} · ${esc(r.type)} / ${esc(r.name)} <small>${r.error ? esc(r.error) : "128 vs 256 MAE " + r.scale + " · " + (r.wrap ? "edge ratios " + r.seams.join(" / ") : "open edges") + " · " + r.ms + " ms"}</small></header><div style="background-image:url(${r.n - (r.n % 10)}.webp);background-position:0 -${128 * (r.n % 10)}px"></div></article>`,
      )
      .join("");
    fs.writeFileSync(
      path.join(dir, "index.html"),
      `<!doctype html><meta charset=utf-8><title>CrowTex material review</title>
 <style>body{margin:24px auto;width:1024px;background:#131417;color:white;font:14px system-ui}header{padding:12px 0}small{float:right;color:#c4cad2}div{height:128px;background-color:#282b31}nav{position:sticky;top:0;padding:12px 0;background:#24282c}span{display:inline-block;width:128px;text-align:center}input{padding:8px;width:340px}</style>
 <h1>CrowTex · ${rows.length} material checks</h1><p>3D uses the software thumbnail renderer. Each displacement view is normalized independently. Edge ratios compare boundary changes with interior changes. Strong edges may be intentional. MAE measures average channel difference after 2× downsampling.</p><input placeholder="Filter by surface or preset" oninput="for(const row of document.querySelectorAll('article'))row.hidden=!row.textContent.toLowerCase().includes(this.value.toLowerCase())"><nav>${["Color", "3D", "Normals", "AO", "Roughness", "Displacement", "3 × 3", "ID"].map((t) => "<span>" + t + "</span>").join("")}</nav>${markup}`,
    );
  }
  const errors = await run("window.auditErrors");
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await send("Target.disposeBrowserContext", { browserContextId });
  ws.close();
}
