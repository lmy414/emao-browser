<p align="right"><strong>English</strong> · <a href="../agent-sessions.md">简体中文</a></p>

# Mori Sessions and Workspaces

Use Mori’s Agent Client Protocol (ACP) proxy to continue a sidebar conversation in a local client. For access to signed-in tabs alone, [connect an MCP client](mcp.md). Both paths use the [local host and browser extension](installation.md).

## Continue the same conversation

1. [Choose an agent](usage.md#shared-agent-conversations) and a working directory in the sidebar. Add a page with `@` and send a message to save the conversation in History.
2. Run `node bin/emao-browser.mjs sessions` from the Mori checkout. Match the title, `agentId` and `cwd`, then copy the Mori `sessionId`.
3. In the external ACP client, set the command to `node`. Pass the absolute path to `bin/emao-browser.mjs`, `acp` and the agent ID as separate arguments. Use the same `cwd` as the sidebar.
4. Open the same conversation in the client. For a client that only creates new sessions, append the Mori `sessionId` as the last argument. Ask a follow-up and check both views.

For a checkout at `C:/Tools/mori` and an agent named `opencode`, the client starts the following process. Running it directly in a terminal waits for ACP messages on standard input.

```powershell
node C:/Tools/mori/bin/emao-browser.mjs acp opencode
```

You can also start a conversation through the proxy and open it from **Chat history** in the sidebar. For sessions started independently, discovery and recovery depend on the agent’s session capabilities and writer lock. Run `node C:/Tools/mori/bin/emao-browser.mjs sessions opencode` from the project directory to query that agent.

Two clients attached to the same session share one active agent instance. Prompts run in order. Either client can answer a permission request if it supports interactive approvals. The first valid answer settles the request. Closing the sidebar drops unsent drafts and queued text. A running turn continues until it finishes or you stop it.

## Restore linked pages

The sidebar remembers shared HTTP and HTTPS pages, sources of references and task pages marked for retention. Reopening a conversation matches URLs within the current regular window and container. Mori prefers the original tab, reuses other matches and opens missing pages. It tries to restore focus and any saved scroll position. The browser and website determine sign-in state, form values and current content.

Click the page count next to the conversation title to open **Linked pages**. Choose **Restore all** to reopen missing tabs or **Open pages in a new window** in History to open them in a new window. Opening a historical reference scrolls to and highlights the source when it still matches.

Closing a tab leaves its link intact. Choose **Unlink** to remove the link and its saved references. To stop including a page in future prompts while keeping the link, remove it from the composer.

## Storage and removal

| Location | Contents |
| --- | --- |
| `conversations.json` in the state directory | Mori and agent session IDs, working directory, browser identity, title, pin and archive flags |
| `history-*.json` in the state directory | Visible question and answer text, including excerpts in replies. Tool payloads, attachments and shared page bodies are excluded from this disk cache |
| Extension `storage.local` | Workspace URLs, titles, up to 24 recent references and location details per workspace |

The default state directory is `~/.emaostudio/browser`. Cached text is available for preview while the agent is offline. Resuming after the agent exits requires session loading or resume support. Once the task finishes, **Delete locally** clears the text cache and workspace association and marks the index entry as removed. The agent manages its own history separately.

## Sessions, tasks and pages

| Identifier | Scope |
| --- | --- |
| `sessionId` | Conversation and default browser binding. Calls without recognizable session metadata share the MCP process fallback ID |
| `taskId` | One task within a browser identity and session. Use different IDs for independent work |
| `browserId` and `pageId` | A browser identity and an exact tab. After an extension restart, call `browsers` and `list_pages` again and use each result’s `id` |

Run `snapshot` before acting on a restored page. A `batch` executes up to 20 steps and stops on failure or confirmation. Check the last observation before continuing. Retry only the approved click with its `confirmId`, then submit any remaining steps. See the [action reference](usage.md#action-reference) and [session routing rules](protocol.md#session-and-task-identifiers).

## Defaults

| Situation | Behavior |
| --- | --- |
| Opening the sidebar | Try the last unarchived conversation. Search History by title or URL to choose another |
| Sharing pages | With sharing enabled, use `@` to change the selection. Switching foreground tabs keeps the selected pages. The agent may also use browser tools |
| Working tabs | Prefer one reusable page. Each task can use up to three. Keep result pages with `task_keep` or `task_end` and `keepPageIds` |
| Temporary page cleanup | End the task to close eligible temporary tabs. Abandoned temporary pages are eligible after 15 idle minutes by default. Running, waiting and paused tasks are protected, as are pinned and user-owned tabs |
| Inactive workspace | After 30 minutes, Mori may discard eligible background pages while keeping their tabs. Active, pinned or audible tabs and pages with input fields or media are skipped |

## Regression scenarios

Use clients with the corresponding ACP capabilities for shared-session checks. See the [test suite](development.md#test-suite) for commands.

| Scenario | Expected result |
| --- | --- |
| Alternate prompts between clients | Both views show the same conversation. Completed actions do not replay |
| Switch from page A to B | A stays selected until the user changes the selection with `@` |
| Decline an approval | The agent receives the decision |
| Answer in both clients | Only one answer takes effect |
| Reconnect the sidebar | The current turn and outstanding approvals are visible |
| Read a series of articles | Reuse the working page and keep the user’s original tabs |
| Request a fourth page | Reuse an eligible temporary page or report the limit |
| Leave a task idle | Reclaim eligible temporary pages after the configured interval, preserving active and waiting tasks |
| Share an MCP process | Ending one task leaves other tasks intact |
| Navigate during a batch | A stale target stops subsequent actions and preserves completed receipts |
| Restart with duplicate tab titles | Obtain fresh page IDs and verify the URL before acting |
| Take over a task | Suspend its browser actions and observe the page again after handing it back |

## Protocol references

- [ACP session setup](https://agentclientprotocol.com/protocol/v1/session-setup) covers loading and resuming conversations.
- [ACP TypeScript SDK](https://agentclientprotocol.com/libraries/typescript) and [ACP Registry](https://agentclientprotocol.com/get-started/registry) cover client integration and agent discovery.
- [OpenCode MCP context](https://opencode.ai/docs/mcp-servers/#context) describes `_meta["ai.opencode/sessionID"]`.
