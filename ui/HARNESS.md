# Webtool AI

Open **AI assistant** and use **API settings** to connect Gemini or an OpenAI-compatible chat completions endpoint. The assistant reads any previously saved Gemini model/key or custom endpoint/model/key from this browser. If you previously used the built-in connection, enter your own key. Requests go directly to the configured endpoint and follow your provider's pricing and quotas.

Use **New** or **Conversations** to switch threads. Choose **Project mode** to let the assistant inspect, edit, and test a project. **Files** opens the source editor, folder import, and ZIP download. Open a file before replacing its contents. Project edits use version checks and commit as one transaction.

Project mode asks the model for one JSON action at a time and sends back the actual result. Playwright tests exercise this through the HTTP API path using a fixture endpoint. A bad or truncated response is rejected before any tool runs. **Stop** cancels the API request or isolated execution. **Continue task** restarts from the saved checkpoint. Project mode requires passing tests on the latest edited revision before it can report verified completion. When verification is unavailable, the assistant can report a blocker.

Project execution supports saved CommonJS JavaScript files and JSON modules in an isolated browser worker. Use `test(name, fn)` and `assert.equal(actual, expected)` in saved `.test.js` or `.spec.js` files. The worker has an eight-second deadline. Projects and conversation history are stored in the current browser. Download a ZIP before clearing site data or changing devices. Use revision-controlled local copies for larger projects.

Run `npm run typecheck`, `npm run build`, and `npm run test:assistant` to verify changes. The assistant is authored in `ui/assistant/` and embedded into `WebTool.html` by the build.
