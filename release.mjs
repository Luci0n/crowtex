import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(path.join(root, name), "utf8");
const write = (name, text) => writeFileSync(path.join(root, name), text, "utf8");
// Every local runtime script and stylesheet must use the release cache key.
const assets = /(?:src|href)="([\w./-]+\.(?:js|css))(?:\?v=([^"]*))?"/g;
const pattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/;
const [argument, ...extra] = process.argv.slice(2);
try {
  if (!argument || extra.length) throw Error("Use: node release.mjs <version> or node release.mjs --check");
  const check = argument === "--check",
    manifest = JSON.parse(read("version.json")),
    version = check ? manifest.version : argument;
  const parsed = pattern.exec(version);
  if (!parsed) throw Error("Use a version such as 0.9.0-beta.1 or 1.0.0");
  const channel = parsed[4] || "stable";
  let html = read("index.html");
  if (!check) {
    html = html.replace(
      /(<meta name="crowtex-version" content=")[^"]+(")/,
      (_, before, after) => before + version + after,
    );
    html = html.replace(/(<span class="version">)[^<]+(<\/span>)/, "$1" + version + "$2");
    html = html.replace(/(<p id="appVersion">)CrowTex [^<]+(<\/p>)/, "$1CrowTex " + version + "$2");
    html = html.replace(assets, (tag, file) => tag.slice(0, tag.indexOf('"') + 1) + file + "?v=" + version + '"');
    const notes = read("README.md").replace(
      /\[CrowTex [^\]]+\]\(https:\/\/luci0n\.github\.io\/crowtex\/\?v=[^)]+\)/,
      "[CrowTex " + version + "](https://luci0n.github.io/crowtex/?v=" + version + ")",
    );
    write("index.html", html);
    write("README.md", notes);
    write("version.json", JSON.stringify({ version, scheme: "public-semver", channel }) + "\n");
  } else {
    if (manifest.scheme !== "public-semver" || manifest.channel !== channel)
      throw Error("Release manifest scheme/channel mismatch");
    for (const expected of [
      '<meta name="crowtex-version" content="' + version + '"',
      '<span class="version">' + version + "</span>",
      '<p id="appVersion">CrowTex ' + version + "</p>",
      "session.js?v=" + version,
    ])
      if (!html.includes(expected)) throw Error("Version drift: " + expected);
    for (const [, file, key] of html.matchAll(assets)) {
      if (key !== version) throw Error("Version drift: " + file);
      read(file);
    }
    if (!read("session.js").includes('meta[name="crowtex-version"]'))
      throw Error("Runtime version must come from the generated page metadata");
  }
  console.log((check ? "Verified " : "Prepared ") + version + " (" + channel + ").");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
