import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Exercise the real CLI inside an isolated copy. Never bump the checkout.
test("release stamps every script and stylesheet and rejects stale cache keys", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "crowtex-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const copy = (file) => {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, readFileSync(new URL("../" + file, import.meta.url)));
  };
  const run = (argument) => spawnSync(process.execPath, ["release.mjs", argument], { cwd: dir, encoding: "utf8" });
  for (const file of ["index.html", "release.mjs", "version.json", "README.md"]) copy(file);
  const page = join(dir, "index.html");
  const assets = (html) => [...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))\?v=([^"]+)"/g)];
  const original = assets(readFileSync(page, "utf8"));
  for (const [, file] of original) copy(file);
  const version = "7.8.9-beta.42";
  const bump = run(version);
  assert.equal(bump.status, 0, bump.stderr);
  const check = run("--check");
  assert.equal(check.status, 0, check.stderr);
  const html = readFileSync(page, "utf8");
  assert.equal(assets(html).length, original.length);
  for (const [, file, key] of assets(html)) assert.equal(key, version, file);
  writeFileSync(page, html.replace("styles/editor.css?v=" + version, "styles/editor.css?v=old"));
  const stale = run("--check");
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /Version drift: styles\/editor.css/);
});
