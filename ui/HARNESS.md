# AI execution harness

The assistant runs a model → tool → observation loop. A tool call executes code in the app or on an explicitly connected local runtime; its receipt goes back to the model before the next decision. Plans, tool arguments, results, errors, usage and pending batches are saved in IndexedDB. The model API remains responsible for the decisions and generated content.

## Use

Open **AI assistant** and describe the result you want. The project button above the transcript opens saved files. Import a text folder there to work on existing code. The assistant can read and search files, make version-checked edits, execute JavaScript, run tests, fix failures and export the project as a ZIP.

**Runs** opens the execution history. Inspect a trace to see the actual requests and results. Resume reopens the saved conversation and coding workspace, then continues any remaining calls in the batch. Draft text and unsent attachments stay in the composer. Each resume starts a new session budget. **Run settings** controls step, reported-token and time limits. Limits are checked between operations; a response can exceed the remaining token allowance. These limits are not a provider billing cap.

Conversations are saved separately. **New chat** retains the previous conversation. Switching conversations is disabled during active work. Code projects are independent of conversations, and the active project is shown above the transcript.

## Browser execution

JavaScript executes in a disposable worker launched from a sandboxed, opaque-origin iframe. Its CSP blocks network access. It cannot read the app's DOM, account storage or API settings. A parent timer terminates runaway execution. Stop discards uncommitted worker writes.

The runtime supports CommonJS and JSON modules from project files. It does not emulate Node, an OS terminal, npm packages, Python, or browser automation. Static HTML previews disable scripts, network requests, forms and external resources.

Available JavaScript helpers:

| Helper | Behavior |
| --- | --- |
| `require('./module')` | Load a saved CommonJS or JSON module; `.js`, `.json` and `/index.js` resolution |
| `console.log/info/warn/error` | Capture bounded output |
| `fs.readFile(path)` | Read a workspace text file |
| `fs.writeFile(path, text)` | Stage a text write; commit only after successful execution |
| `fs.exists(path)`, `fs.listFiles()` | Inspect the snapshot |
| `assert(value)`, `assert.ok(value)` | Check truthiness |
| `assert.equal(actual, expected)` | Check with `Object.is` |
| `assert.deepEqual(actual, expected)` | Compare JSON-compatible structures, independent of object key order |
| `assert.throws(fn, regex)`, `assert.rejects(fn, regex)` | Check exceptions and asynchronous rejection |
| `test(name, fn)` | Register a synchronous or asynchronous test |

For example, save `add.js`:

```js
module.exports = (a, b) => a + b;
```

Then save `add.test.js` and choose **Run tests**:

```js
const add = require('./add');
test('adds positive numbers', () => assert.equal(add(2, 3), 5));
test('handles negative numbers', () => assert.equal(add(-2, 1), -1));
```

Tests run against the saved revision. Test file writes are discarded. The result includes every test, elapsed time, logs, stack traces and an exit code. An edit invalidates the previous verification. Every project changed during a run needs a current verification receipt. Run the project tests, execute a saved entry point, or run inline assertions registered with `test()`. A plain calculation leaves verification unchanged. When browser execution writes files, verify the saved revision in a follow-up call. This verifies that checks ran; it cannot prove the model chose sufficient checks. The model can record `blocked` with an explanation when execution or a requirement is unavailable.

Browser storage limits are explicit: 1 MB per text file, 12 MB per project, up to 50 edits in one atomic transaction, 20 source snapshots bounded to approximately 8 MB, 500 tests, 200 log entries and a 30-second maximum worker timeout. A stale version or ambiguous text replacement rejects the entire edit transaction. Snapshots and operation receipts are retained in bounded history. Download important work before clearing site data.

## Optional local shell

To run shell commands, Python, git, package managers and other installed tools, start the included host on a computer you control with Node 22 or later:

```sh
npm run agent:host
```

In **Run settings → Local shell**, enter `http://127.0.0.1:8766` and the token printed by that command. The token stays in page memory and is not sent to the model or saved in exported traces. Closing the page disconnects it. The host listens on loopback, requires a bearer token and checks browser origins. Defaults allow the repository's Pages origin and local HTTP development. For another static host, set `WEBTOOL_AGENT_ORIGINS` to its exact origin, separated by commas when necessary.

```sh
WEBTOOL_AGENT_ORIGINS=https://your-site.example npm run agent:host
```

Commands run with your operating-system user's permissions. The project directory is a working directory, **not an OS security boundary**. Start this host only for work you trust. Stop the process to revoke access. API keys are not needed by the host; model requests still come from the web app.

Projects are stored in `.webtool-agent/<workspace-id>/`, ignored by Git. Override with `WEBTOOL_AGENT_ROOT`. `WEBTOOL_AGENT_PORT` changes the listening port; `WEBTOOL_AGENT_TOKEN` supplies a token instead of generating one. Do not publish a token or bind this host to a public network.

The browser synchronizes saved source before a command starts. `run_command` returns actual output and either an exit code or a running session id. `command_status` polls a session; `command_input` writes stdin; `command_stop` terminates it. On POSIX systems, Stop terminates the command's process group. Source changes synchronize back when the command finishes, with a revision conflict check. Browser edits made during a command are not overwritten. The host retains the local files if synchronization fails.

Source sync excludes symlinks, binaries, files over 1 MB, `.git`, dependencies, virtual environments, caches and `dist`/`build` output. At most 1,000 text files and 12 MB are captured; at most 50 changed files are applied back in one operation. Command sessions expire when the host stops. Commands have a ten-minute maximum lifetime and bounded output. After a browser reload, inspect the local project directory before restarting an unacknowledged command.

The included runtimes do not require paid execution infrastructure. Model API use may cost money or be subject to free-tier limits. Provider charges, quotas, browser CORS and local-network access rules are outside the harness's control. The host provides no paid browser service or external execution account.

## Provider protocol and recovery

The adapter accepts OpenAI-compatible `chat/completions` endpoints, including compatible local model servers with browser CORS enabled. Custom endpoints need the complete URL, model name and any required API key in the existing assistant Settings. Native calls and SSE streams are supported. Providers without native tools can use the single-object JSON tool protocol. Compatibility choices are cached by endpoint and model, so one provider's limitations do not affect another's configuration.

Streamed function arguments are assembled before validation and execution. Truncated arguments are never repaired into executable calls. Provider thought-signature metadata is replayed unchanged. Request cancellation covers the entire response body, including streams. Rate limits respect `Retry-After` with bounded retries. The UI shows provider-reported usage when available; it does not estimate missing usage as a billable amount.

Every native tool call batch is saved before execution. Acknowledged calls are skipped on resume. Workspace mutations carry operation receipts to prevent replay during recovery. For interrupted tools whose outcome is unknown, the harness reports that uncertainty instead of repeating the side effect. A browser-wide lock prevents two tabs from starting model runs concurrently. Older complete turns can be replaced in the request context by a goal/plan/receipt summary; the complete transcript remains saved locally. Recent native call/result groups remain intact.

Sending a file into Chat requires an explicit sharing approval in the transcript. Project edits and isolated execution proceed automatically within the task. Local shell tools become usable only after connecting the local runtime.

## Implementation and verification

| Source | Responsibility |
| --- | --- |
| `agent.js` | Run lifecycle, native/JSON tool loop, checkpointing, validation, context and completion checks |
| `workspace.js` | IndexedDB source projects, atomic edits, search, diffs, rollback and ZIP export |
| `code-runtime.js` | Worker execution, CommonJS loading and test runner |
| `provider.js` | HTTP/SSE adapter, metadata preservation, cancellation and retries |
| `harness-tools.js` | Browser tool contracts and instructions |
| `local-runtime.js` | Optional loopback host client, command sessions and source synchronization |
| `harness-ui.js`, `harness-bridge.js`, `harness.css` | Project editor, plans, conversations, traces, approvals and app integration |
| `conversation.js` | Durable, separate conversation history |
| `../scripts/agent-host.mjs` | Optional token-authenticated local shell host |

`npm run build` embeds the sources in `WebTool.html`. Commit sources and generated output together. The build must remain idempotent.

```sh
npm ci --ignore-scripts
npm run build
npx playwright install chrome
npm run test:host
npm run test:ui
```

The browser suite starts and closes its own local HTTP server. `WEBTOOL_URL` uses an already running server; `WEBTOOL_CHROME` selects a browser executable. `npm run test:harness` runs only the harness checks. Tests use controlled model responses and real tool execution, including a failing test repaired by the next model action, partial-batch resume, cancellation, isolation, conflicts, local-shell source sync and persistence. They do not spend model API credits or send Chat messages. Actual provider quality and quota availability require a separately authorized live check.
