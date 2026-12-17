# Changelog

## 1.2.0

- Accounts sub-tab: every account card (OpenCode Go, DeepSeek, ApiMira…) folds by its caret, cards start folded, and the choice is remembered.
- OpenCode Go limits block under the accounts: month usage with a forecast curve and the monthly limit line, average daily pace, 5-hour / weekly / monthly limit tiles with reset times, and a separate small balance tile.
- Limits come live from OpenCode Go while the plugin reads the existing `OPENCODE_GO_API_KEY`; the month curve is built from this plugin's own per-model daily usage and ends on the vendor's figure.

## 1.1.0

- Statistics tab folds: «В целом», the heat grid, accounts, models, sessions and history each have a caret; account cards (OpenCodeGo, DeepSeek, ApiMira…) start folded and open on click; the choice is remembered between visits.
- Models table gets a header row and an «Ср. запрос» column — the average cost of one request on that model. A session picked there opens its history even when the history block was folded.
- Request history everywhere (all sessions, a session's timeline, the journal tail) is ordered newest first.

## 1.0.0

First stable release. Requires DSH `^0.3.0-rc.1` (`engines.dsh`), checked on `0.3.0-rc.1`:

- the host half answers on `/dsh-expenses/api/v1/usage`, `/stats` and `/settings` against the 0.3.0 session store;
- the client half registers through `ctx.slots.inject` / `ctx.slots.register` with a factory id equal to the package name, as 0.3.0 expects.

Content of 0.9.0, unchanged:

- Sessions table: cost, input/output tokens, requests and tool calls per session, including chats without subagents; subagents roll up into the parent row when collapsed. Session folders are shown and sortable.
- Statistics tab: per-model breakdown, 365-day heat grid, day/week/month history, average/max/min request cost.
- Accounts tab: subscription purchase rate with a wallet model, per-model subscription allowances (`×N` badges), top-up rates, currency switch ₽ / $ / ¥.
- Composer receipt with the running cost of the chat.
- Economy mode: budget warnings, cache-hygiene warnings, request journal in `~/.dsh/storages/dsh-expenses/requests.log`, provider-config patch and prompt generators.
