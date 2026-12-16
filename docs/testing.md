# Testing CrowTex

Run commands from the repository root. Use Node 22.13 or newer with its built-in test runner and WebSocket implementation. No dependency installation is required.

## Which checks should I run?

Start with the fast checks. Follow every branch that applies to the change.

```mermaid
flowchart TD
    Fast["npm test"] --> Scope{"What changed?"}
    Scope -->|Startup, worker or export| Smoke["Browser smoke check"]
    Scope -->|Presets, controls or projects| Workspace["Workspace check"]
    Scope -->|Material appearance| Catalog["Visual catalog"]
    Smoke --> Review["Try the affected workflow"]
    Workspace --> Review
    Catalog --> Inspect["Inspect maps, repeats and lighting"]
    Inspect --> Review
```

The [browser commands](#browser-checks) use `--smoke` and `--workspace`. Run the same command without a flag to build the visual catalog.

## Fast checks

```sh
npm test
```

This checks release metadata and asset versions, parses runtime scripts, loads the engine without a DOM, validates every surface's defaults, and exercises preset migration, wrapping and worker row boundaries. The release test changes a temporary copy and verifies that stale stylesheet keys fail validation.

For a focused run, use `node --test tests/engine.test.mjs` or `node --test tests/release.test.mjs`.

## Browser checks

Serve the repository using the command in [the development guide](architecture.md). Start a dedicated Chromium instance in another terminal. For example, in PowerShell with Chrome installed under Program Files, use a separate temporary profile.

```powershell
$profilePath = Join-Path $env:TEMP "crowtex-browser-tests"
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" "--user-data-dir=$profilePath" --remote-debugging-address=127.0.0.1 --remote-debugging-port=9234
```

Keep the debugging port local. The runner opens an isolated browser context for each invocation and disposes it when done. Close the dedicated browser after testing.

```sh
node tools/audit-catalog.mjs http://127.0.0.1:5186/ 9234 ../crowtex-review --smoke
node tools/audit-catalog.mjs http://127.0.0.1:5186/ 9234 ../crowtex-review --workspace
```

- **Smoke** exercises first visit, tutorial input blocking, worker output for each default surface, the road marking reference, and texture export from 3D with a changed aspect ratio.
- **Workspace** checks recovery of generated and imported projects, truncated files, original image bytes, pinned maps, layers, palettes, camera state, search, comparison, preset controls, shuffle validation and preview caching. It also renders each built-in preset at 64 Ã— 64 and checks the numeric channels for nonfinite values. For each default surface it also compares an incremental scratch-opacity edit against a fresh worker render, including every generated channel. The timing probe is diagnostic. It has no speed threshold.
- **Visual catalog** runs when both flags are omitted. It writes a searchable gallery, WebP sheets and metrics into the output directory. Use a dedicated directory because a repeated run replaces report files. See [how to interpret it](workspace.md#reproducing-the-audit).

A browser error or unhandled rejection fails the run. For startup failures, check the first error and the order of the deferred scripts. If only worker output fails, inspect the dependency list in [workers.js](../src/render/workers.js).

## Reference images and maps

[reference.json](../tests/reference.json) stores four unsigned FNV-1a hashes per material in RGBA, height, normal and roughness order. They were captured before extracting the engine, at 64 Ã— 64 with seed 8241, default settings and no layers. The final three hashes are for encoded map pixels. Node checks seven materials. Chromium covers the eighth because road paint requires Canvas.

These are exact comparisons. If a hash changes, first compare the corresponding images and channels, check the seed and defaults, then verify main-thread and worker output together. Canvas rasterization can vary across browser versions. Update only the reviewed expectations for intentional changes and explain the visual difference.

## Manual checks before publishing

- Check small phone and desktop layouts. Scroll Make, switch tabs and confirm that the header stays pinned and the preview remains stable.
- Try both welcome choices in fresh profiles. Test keyboard navigation, Escape and reduced motion. Verify that the tutorial blocks unrelated controls.
- Inspect seams on tiled materials, transparency on cutouts and moving highlights on glass or metal. Numeric tests cannot establish visual quality.
- Save and reopen a project. Compare a downloaded image with its preview and check the channels in a map export.
