# CrowTex releases

The first formal public release is **v0.9.0-beta.1**. Earlier 3.x labels were development build labels, before formal GitHub releases. The public beta series represents a substantial core feature set undergoing testing and hardening before 1.0.

## Release progression

- The first public beta series ran from `0.9.0-beta.1` through `0.9.0-beta.39`.
- Start a new minor version for a substantial feature release, beginning with `0.10.0-beta.1`. Reset the beta number to 1 when the core version changes.
- Increment the beta number for follow-up test builds in the same series, for example `0.10.0-beta.2`.
- Use the patch number for a dedicated maintenance release of an existing core version.
- `1.0.0-rc.1`: a release candidate with the planned stable scope complete.
- `1.0.0`: the stable release, after the release candidate passes validation.
- After 1.0, use patch versions for compatible fixes, minor versions for compatible features, and major versions for incompatible changes.

The public version changes for a release batch, rather than for every commit. Save-file format versions are independent of the application version; compatible autosaves and presets must continue to load.

## Git and squash merges

The approved one-time pre-beta cleanup collapsed 51 development commits into the single Beta 1 baseline. The complete original history is retained in `codex/archive/pre-beta-history-20261213`; the original release tag is retained as `archive/v0.9.0-beta.1-pre-squash`.

From this baseline onward, keep published `main` history and release tags intact. Work on feature branches, open pull requests, and squash each completed feature PR into one meaningful commit when merging. Multiple features can belong to one beta release. Release notes summarize the delivered behavior across those commits.

## Prepare a release

1. Run `node release.mjs 0.10.0-beta.1` with the intended version. It updates `version.json`, page metadata, visible labels, the local script and stylesheet cache keys, and the README's direct release link.
2. Update `CHANGELOG.md` with user-facing changes and known limitations.
3. Run `npm test` and the relevant [browser checks](docs/testing.md). For workspace changes, verify procedural and imported-image recovery after refresh and reopening, on desktop and mobile; test storage failures and palette/map preservation.
4. Merge the release changes, wait for GitHub Pages deployment, and verify the live page, recovery script, version manifest, and direct versioned link.
5. Tag the exact release commit as `v<version>`. Publish alpha, beta, and release-candidate GitHub releases with the **pre-release** flag. Publish stable releases without that flag.

## Stable-release criteria

The primary texture workflow must be reliable on supported desktop and mobile browsers. Session recovery, transparency, seamless tiling, material maps, export, responsive controls, and accessibility must have passing checks. Document known limitations, verify migration from the previous beta, and keep portable export/backup available.

## Local preview

Run `python tools/preview.py` from the repository root and open [CrowTex locally](http://127.0.0.1:5186/). For phone testing on a trusted network, pass `--bind 127.0.0.1 --bind <your-LAN-IP>` and open the LAN address on port 5186.

The preview server versions scripts and styles by content and serves the working tree directly. Open tabs check for changes to HTML, JS and CSS. Choose **Save and reload** to restore the current session at the same URL. Reloading starts a new undo history. The update button and file checks run only on the local preview server. Public builds still use the release version.
