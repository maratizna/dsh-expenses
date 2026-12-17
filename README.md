# dsh-expenses-analytics

Cost, token and tool-call analytics for [DeepSeek Harness](https://github.com/deepseek-ai/dsh) sessions — computed from local session logs, without a single model call or a single token spent.

Installs from npm as `dsh-expenses-analytics`; inside DSH the plugin keeps the id `dsh-expenses` (sidebar entry, `/dsh-expenses/api` routes, data in `~/.dsh/storages/dsh-expenses/`).

![Costs](https://raw.githubusercontent.com/maratizna/dsh-expenses/main/shots/folded-sessions.png)

## What it does

**Costs** — a table of every session: input, output, requests, tool calls, created/last-activity dates and cost. Columns sort (including by name and by folder), and the «created / activity» pair sorts too. A chat assembled from several sessions is one row, subagents are nested rows: collapsed rows give the sum with subagents, expanded rows show their own numbers. The «All chats / By folder» mode groups sessions by working directory with a per-folder total.

**Statistics** — average, maximum and minimum request cost, a 365-day heat map, models with their spend share, day/week/month breakdowns. Clicking a bar filters history to that interval; the peak bar additionally shows its amount.

**Accounts** — wallets and subscriptions: top-ups, price per million tokens, monthly per-model quota. For a subscription it computes «how much you paid and how many tokens that buys at list price», so the table shows the real cost next to the list price. Every account card folds by its caret. Under the cards the OpenCode Go block shows the vendor's live 5-hour, weekly and monthly limits and their reset times, the month curve with its forecast and the monthly limit line, the average daily pace and a small balance tile.

**Settings** — currencies ₽ / $ / ¥ (the CBR rate is pulled automatically), a pinned purchase rate, per-model tariffs with peak and night windows, budgets and warnings, the request journal.

**Economy mode** — warnings about budget, prefix-cache misses, zero-hit streaks and idle cache, plus a prompt generator for fixing provider output limits. It only warns: it never blocks a request and never rewrites one.

**Composer receipt** — the current session's estimated cost right under the input box.

![Statistics](https://raw.githubusercontent.com/maratizna/dsh-expenses/main/shots/stats.png)
![Settings](https://raw.githubusercontent.com/maratizna/dsh-expenses/main/shots/settings.png)

## Install

```sh
dsh plugin add dsh-expenses-analytics
```

From a local checkout while developing:

```sh
dsh plugin --profile desktop add /path/to/dsh-expenses
```

The package declares `dsh.bundle` (`cordis.patch.yml`) and adds one sidebar entry.
It declares `"engines": { "dsh": "^0.3.0-rc.1" }`: it is checked on DSH 0.3.0-rc.1 and is
refused below that version instead of failing at runtime.

## Privacy

- Reads DSH session logs and the plugin's own files in `~/.dsh/storages/dsh-expenses/`.
- Writes only there: tariffs, summary cache, settings, `requests.log`, `PROMPT.md`.
- Network is used for reference data only: the CBR rate, the DeepSeek price page, the `models.dev` catalog, Apimira tariffs and the OpenCode Go usage endpoint (with the profile's existing `OPENCODE_GO_API_KEY`). No conversation content is ever sent.
- No model calls, no token spend, no telemetry.

## Honest limits

- Every figure is an estimate from list prices, not a provider invoice.
- Subscription prices and quotas are a snapshot and go stale; both are editable by hand.
- Output limits for `extract` and `code` are labels, not enforcement: the provider config change is shown as a diff and must be applied by hand.
- The economy mode warns; it does not block requests.

## Feedback

- Bug or idea: [Issues](https://github.com/maratizna/dsh-expenses/issues) — the templates ask for what is needed.
- Mail: maratizna@gmail.com.

## License

MIT.

---

## По-русски

Плагин для DSH: считает расходы, токены и вызовы инструментов по всем сессиям — из локальных журналов, без обращения к модели и без единого потраченного токена.

- **Расходы** — таблица по сессиям (вход, выход, запросы, инструменты, даты, стоимость), сортировка по колонкам, режим «Все чаты / По папкам», слияние чатов и вложенные субагенты.
- **Статистика** — средняя, максимальная и минимальная стоимость запроса, тепловая карта за год, модели с долей расхода, разрезы день/неделя/месяц.
- **Аккаунты** — кошельки и подписки, квоты по моделям; рядом с ценой по прайсу видна реальная стоимость подписки.
- **Настройки** — валюты ₽ / $ / ¥, закреплённый курс, тарифы с пиковыми окнами, бюджеты и предупреждения, журнал запросов, экономный режим (только предупреждает).
- **Квитанция** — оценка стоимости текущей сессии под полем ввода.

Ставится как `dsh plugin add dsh-expenses-analytics`. Цифры — оценка по прайсу, а не счёт провайдера. Ошибки и идеи — в [Issues](https://github.com/maratizna/dsh-expenses/issues).
