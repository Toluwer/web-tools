# Webtool interface

See [AI assistant](HARNESS.md) for API setup, conversations, and coding projects.

The presentation layer is authored here and embedded into the standalone HTML files. There are no additional stylesheet or script requests at runtime.

- `webtool.css`: application shell, workspaces, chat, dialogs, previews, and responsive layouts.
- `shell.js`: workspace layout, persistent navigation, tool search, and keyboard behavior.
- `icons.js`: the shared stroke icon set used by navigation, chat controls, and file tools.
- `office.js` and `workspaces.css`: the local file library, paged Office previews, and document/presentation authoring.
- `slides-entry.mjs` and `vendor/`: pinned browser engines and their license notices.
- `word-entry.mjs`, `presentation.js`, `media.js`: Word generation, slide authoring, and source media.
- `pagination.js` and `office-editor.js`: natural document pagination and generated-file source editors.
- `browser.css`: default browser chrome, new tab, settings, panels, and dialogs. Explicitly selected optional GUST skins remain available.
- `loading.css`: browser loader and main loader loading/error states.
- `browser-loader.html`: source for the browser launch window, embedded into `WebTool.html`.

Run `npm ci --ignore-scripts` once, then `npm run build` after editing these files. The script replaces the embedded presentation and is idempotent. Commit the sources and generated HTML together. Run `npm run vendor:office` only when refreshing the pinned vendor bundles; it regenerates their notices too.

## Documents

Documents stores imported and editor-created files in IndexedDB. Clearing site data deletes these local files.
DOCX previews use docx-preview with page surfaces, headers, footers, tables, images, fonts, footnotes, endnotes, and supported review markup. Long content is paginated in the browser, including paragraph splitting and continuation tables with repeated headers. PPTX previews use Office Kit's SVG renderer, preserve the slide canvas and individual element positions, and expose speaker notes. The viewer includes an outline, zoom, automatic fit, search, download, print, and fullscreen presentation with arrow-key navigation. Chat attachments use the same engines. Preview rendering is browser-based: unsupported Office features and unavailable fonts can differ from Word or PowerPoint. The exported file keeps native Office pagination. Rapid file changes abort obsolete preview loads.

`WTOffice.createDocument(spec)` uses the maintained `docx` library instead of hand-written package XML. It supports rich runs and inline Markdown, six heading levels, nested lists and checklists, merged tables and cell content, images with captions/credits, linked contents, cover pages, footnotes and citations, references, real columns, and mixed-orientation page sections. `WTOffice.createPresentation(spec)` supports independent text, shapes, lines, images, SVG input, tables, editable charts, editable node/connector diagrams, groups, repeated master elements, image backgrounds, sources, and speaker notes. Colors and image sizing are normalized; invalid inputs produce element-specific errors and potential overflow produces retained warnings. Slide coordinates use inches, with no preset-only or 24-slide ceiling.

Generated files support preview, content and layout edits, undo/redo, and saved revisions. Imported files remain available for preview and download. The editor keeps up to ten prior revisions within its size limit.

Previews use sandboxed frames without script execution. Active DOCX HTML chunks are disabled. Imported files above 80 MB and images above 12 MB are rejected; browser document pagination is bounded to 250 additional pages. The original remains downloadable. Source editors do not provide a complete Word or PowerPoint feature set.

## Wisp pool

`data/wisps.json` records 57 distinct hostnames that passed the recorded audit, including 50 additions to the previous pool. Each entry has its documented source, audit time, and latency. Verification requires a real Wisp TCP tunnel and a certificate-validated HTTPS 200 response from example.com; a WebSocket upgrade alone does not pass. Public endpoints can subsequently change or become unavailable.

Run `npm run audit:wisps` to write a fresh audit to ignored `artifacts/wisp-https-audit.json`. Optional `scripts/discover-wisps.cjs` collects publicly documented candidates through authenticated GitHub CLI search and checks HTTP transport. Review and verify candidates before updating the tracked pool. Runtime benchmarking uses four workers and runs in the background so the new tab is usable immediately.

## Design values

| Role | Value |
| --- | --- |
| Outer shell | `#141414` |
| Sidebar | `#171717` |
| Workspace | `#181818` |
| Panel | `#232323` |
| Selected row | `#292929` |
| Composer | `#363636` |
| Text | `#f3f3f3` |
| Secondary text | `#969696` |
| Primary action / focus | `#3b82f6` |
| Border | `#303030` |

Desktop navigation uses a 52 px icon rail and 228 px contextual sidebar. Screen headings are 25 px, normal UI text 13–14 px, and metadata 11–12 px. Use explicit flex/grid gaps between labels and values; never depend on a leading space in generated text. Use 12–20 px panel radii and rounded primary buttons. The compact mobile navigation keeps all workspaces accessible, with contextual filters moved above the content.

## Verification

Serve the repository over HTTP on port 8765, for example with `python -m http.server 8765`. With Playwright and Chrome available, run:

```
npm run test:ui
```

`WEBTOOL_URL` changes the server URL. `UI_OUTPUT` changes the screenshot/download directory (default `artifacts/ui`, ignored by Git).

The checks navigate main workspaces at desktop, tablet, and mobile widths, exercise the finder and API settings, and check overflow and script errors. Controlled fixtures verify populated screens, downloads, advanced DOCX/PPTX, atomic edits, revision rollback, source editing, rapid preview changes, workspace removal and mobile layouts. A 27-slide export checks the removed slide ceiling. Browser checks cover its new tab and settings. These regression fixtures never contact the AI provider or create chat accounts/messages.  Authenticated chat and movie playback are not asserted.

`GUST.html` remains an AGPLv3 derivative with its upstream notices and `LICENSE-GUST.txt` retained. Office engine licenses are retained in `vendor/THIRD_PARTY_NOTICES.md` and the adjacent license files.

## Chat reconciliation

`chat-history.js` retains device history in IndexedDB. Account saves use fresh GitHub blob SHAs with merge-and-retry for conflicts; saves arriving while another request is in flight remain dirty. UTF-8, edits, deletion tombstones, ownership and explicit history wipes are preserved across reconciliation. Device history is never shortened to fit a transport payload. Recent-message rendering is paged separately from storage.

Guest synchronization still uses the existing public TextDB/ntfy services. TextDB updates now use form bodies rather than URL query payloads, with its documented 200,000-character limit. It provides no compare-and-swap transaction; guest concurrent saves are best effort and cannot provide the same guarantees as authenticated account synchronization. Oversized or failed writes remain unsynced and do not erase local history. Temporary file-hosting URLs can expire, but their chat records are retained. No new production messaging backend is deployed by this change.
