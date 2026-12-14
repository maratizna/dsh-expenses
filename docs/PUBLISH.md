# Публикация dsh-expenses в маркет DSH

Контекст собран 09.12.2026 с `awesome-dsh-plugin`, npm registry и машинного индекса маркета.

## Как устроена витрина

У маркета два слоя, и нужны оба.

1. **Каталог `awesome-dsh-plugin/awesome-dsh-plugin`** — список плагинов. Данные лежат не в README, а в `data/plugins/`, по файлу на плагин: `data/plugins/<owner>__<repo>.yml`. README (в том числе `README.zh.md`) генерируются из этих файлов скриптом; править их руками нельзя, иначе PR не пройдёт регенерацию.
2. **Машинный индекс `dsh-plugin-catalog/index.json`** — то, что читают сам DSH (Plugins → Discover → Index sources, с 0.2.1) и `dshmarket`. Формат 1, сейчас в нём 7 987 плагинов. Источник данных — **опубликованные на npm пакеты**; GitHub-only записи в индексе не появляются.

Форма записи индекса (по живой выборке):

```json
{
  "name": "dsh-expenses-analytics",
  "title": "maratizna/dsh-expenses",
  "description": { "en": "...", "zh": "..." },
  "homepage": "https://awesome-dsh-plugin.com/p/maratizna/dsh-expenses/",
  "repository": { "url": "https://github.com/maratizna/dsh-expenses" },
  "metadata": { "category": "usage", "keywords": [], "labels": [], "sortKeys": {} },
  "versions": [{ "version": "1.0.0", "publishTimestamp": 1794238659, "source": { "type": "npm" }, "engines": { "dsh": "^0.3.0-rc.1" } }]
}
```

Отсюда главное: **карточка в маркете = запись в каталоге + живая версия на npm**. Без npm в Discover плагина не будет.

## Что обязательно

- Публичный GitHub-репозиторий, созданный **не менее суток** назад (CI проверяет возраст).
- Топик репозитория `dsh-plugin`.
- `package.json` с `dsh.bundle` (`{ "patch": "./cordis.patch.yml" }`) и `cordis.patch.yml` в корне. Только `dsh.client` — не устанавливается; это самая частая причина отказа.
- Реальный рабочий код, а не заглушка; описание в заявке должно совпадать с кодом (цифры и названия API сверяют).
- Активная поддержка: пропавшие и заархивированные репозитории вычищают.

## Имя пакета

`dsh-expenses` на npm занят чужим пакетом (`0.0.1`, maintainer `dushaobindoudou`, «Expense claims — name reserved»). Свободны и проверены: `dsh-expenses-analytics`, `dsh-spend-analytics`, `dsh-usage-expenses`, `dsh-cost-analytics`.

Решение принято: **`dsh-expenses-analytics`**, репозиторий — `https://github.com/maratizna/dsh-expenses`. Имя уже прописано в `package.json`, `cordis.patch.yml` (`name`), профиле `desktop` и локальной папке `node_modules`, бандл виден в `plugin_manager` как `dsh-expenses-analytics` (версия 1.0.0). Внутренний id плагина (`dsh-expenses`, пункт меню, подпись в `cordis.patch.yml`, папка данных `~/.dsh/storages/dsh-expenses/`) не менялся: npm-имя и id плагина живут отдельно.

## Поля package.json перед публикацией

Уже сделано: имя `dsh-expenses-analytics`, описание на английском, снят `private`, добавлены `license`, `author`, `keywords`, `repository`/`homepage`/`bugs` (готовый блок ниже).

```json
{
  "repository": { "type": "git", "url": "git+https://github.com/maratizna/dsh-expenses.git" },
  "homepage": "https://github.com/maratizna/dsh-expenses#readme",
  "bugs": { "url": "https://github.com/maratizna/dsh-expenses/issues" }
}
```

`engines.dsh` стоит `^0.3.0-rc.1`: нижняя граница — точная проверенная версия с пререлизным суффиксом, иначе SemVer отклонит сам 0.3.0-rc.1. Диапазон принимает 0.3.0-rc.x и 0.3.x, но не 0.4.0; на 0.2.x плагин откажется ставиться вместо падения в рантайме.

## Шаги публикации

```sh
# 1. проверить, что в пакет попадает только нужное
npm pack --dry-run

# 2. опубликовать
npm login
npm publish --access public

# 3. проверить установку в отдельном профиле, с точной версией
dsh plugin --profile web add dsh-expenses-analytics@1.0.0
```

Важно: `dsh plugin add` **не устанавливает версию, опубликованную менее 24 часов назад** — pnpm молча берёт последнюю «состарившуюся». Поэтому при проверке свежего релиза версию указывают явно. Демо-профиль лучше держать отдельным (`--profile`), чтобы не ломать рабочий.

Отдельно про сборки: зависимости с install-скриптами (`node-pty` и подобные) валят `dsh plugin add` во всём профиле (`ERR_PNPM_IGNORED_BUILDS`). Здесь зависимостей нет вовсе — этого класса проблем не будет.

## Заявка в каталог

Один файл — `data/plugins/maratizna__dsh-expenses.yml` (готовый лежит в `docs/maratizna__dsh-expenses.yml`, копируется как есть):

```yaml
url: https://github.com/maratizna/dsh-expenses
name: maratizna/dsh-expenses
category: usage
description:
  en: Token, request and tool-call accounting for every DSH session, with per-folder and per-session tables, subagent roll-up, subscription math and a local request journal.
  zh: 为 DSH 每个会话统计 token、请求与工具调用：按文件夹和会话列表、子代理汇总、订阅折算与本地请求日志。
```

Правила, на которых чаще всего спотыкаются:

- `category` — только из списка: `agi ui usage theme model identity session memory tools wsl browser vision voice docs skill workflow git notify dev security remote market fun`. Здесь — `usage`.
- `description.en` — одна строка, заканчивается точкой. Если внутри есть `: ` (двоеточие и пробел) — **обязательно в кавычках**, иначе YAML ломается.
- Комментариев в файле быть не должно: всё, что там лежит, становится данными записи.
- Иконку карточки задают полем `icon:` — ссылка на **растровый** PNG/JPG/WEBP (вектор не принимают), лежащий на GitHub. Для этого нужен `assets/icon-180.png`.
- Поле `zh` можно не писать, но для русскоязычного плагина лучше дать — карточка выглядит законченной.
- Локальная проверка формы: `npm ci && node scripts/generate-readme.mjs` (это тот же валидатор, что в CI, при ошибке — ненулевой код).

Заголовок PR: `Add maratizna/dsh-expenses`. В теле — одна строка о том, что делает плагин, ссылка на npm и скриншот. Ревьюер прочитает код и сверит описание, поэтому формулировка должна быть буквальной.

## Обратная связь

Три канала, каждый со своей ролью.

1. **GitHub Issues** — основной. Шаблоны лежат в `.github/ISSUE_TEMPLATE/`: `bug_report.yml` (что случилось, как повторить, версии DSH и плагина, ОС, валюта, скриншот) и `feature_request.yml`. В `config.yml` — контактная ссылка на почту. Метки: `bug`, `enhancement`, `pricing` (устаревшие цены и квоты), `question`.
2. **Почта `maratizna@gmail.com`** — для того, что не хотят писать публично: скриншоты со своими сессиями, вопросы по цифрам.
3. **В самом плагине** — раздел «Обратная связь» в Настройках: версия плагина и DSH, кнопка «Сообщить об ошибке», открывающая заранее заполненный issue (версии и ОС подставляются), ссылка «Предложить идею» и почта. Это задача для следующего чата; готового блока пока нет.

Релизы: маркет показывает версии, поэтому `npm version` + GitHub Release с коротким списком изменений (и `CHANGELOG.md` в репозитории) — это и есть публичный трек «что починили».

## Что считать «опубликовано»

- [ ] `npm view <pkg> version` отдаёт 1.0.x и `npm view <pkg> dist.tarball` — рабочий архив.
- [ ] В чистом профиле `dsh plugin add <pkg>@<ver>` ставится без предупреждений, после перезапуска в левом меню появляется «Расходы и аналитика».
- [ ] PR в `awesome-dsh-plugin` зелёный и смержен.
- [ ] В Discover (`plugin_market` / dshmarket) поиск по имени находит карточку с иконкой, описанием и версией.
- [ ] Ссылки «Обратная связь» и почта открываются из плагина.
- [ ] README на GitHub показывает скриншоты (абсолютные raw-URL), а не битые пути.

## Статус на 10.12.2026

- Репозиторий создан и запушен: https://github.com/maratizna/dsh-expenses — public, ветка `main`, описание про стоимость/токены/инструменты. Топики: `analytics`, `cost-tracking`, `deepseek-harness`, `dsh`, `dsh-plugin`, `llm-usage`.
- Коммиты: `c1b079b` — версия 0.9.0; `007bf07` — README английским первым, иконка, чистка `shots/`; `484d7ac` — версия 1.0.0, `engines.dsh`, `CHANGELOG.md`.
- README: английский сверху, блок «По-русски» ниже; картинки — raw-URL (`shots/folded-sessions.png`, `stats.png`, `settings.png`), все три отдают 200.
- Иконка: `assets/icon-180.png` — 180×180, плитка `#151a21`, белая иконка; растровая, лежит на GitHub, прописана в `docs/maratizna__dsh-expenses.yml`.
- PR в каталог: https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/22118 — один файл `data/plugins/maratizna__dsh-expenses.yml` (+7 строк), CI идёт.
- npm: имя `dsh-expenses-analytics` свободно (registry отдаёт 404), но вход не выполнен — токена нет ни в одном npmrc. Нужен `npm login`, после него `npm publish --access public` из папки плагина.
- Репозиторий создан 10.12.2026, а CI каталога проверяет возраст (не меньше суток): PR может покраснеть по этому пункту — перезапуск проверки после 11.12.2026.

## Статус на 14.12.2026

- Версия 1.0.0: `engines.dsh` = `^0.3.0-rc.1`, `CHANGELOG.md`, `README.md` с требованием к DSH. `npm pack --dry-run` → `dsh-expenses-analytics-1.0.0.tgz`, 12 файлов, 120 КБ.
- Проверено на работающем DSH **0.3.0-rc.1**: `/dsh-expenses/api/v1/usage` 200 (355 КБ, есть `timings`), `/stats` 200 (360 КБ, есть `heat`), страница отдаёт `dsh-expenses-analytics/client.js`; механизм `ctx.slots.inject`/`register` в 0.3.0 не менялся (`references/ui-plugin.md`), id клиентской фабрики = имя пакета.
- `plugin_manager` после смены версии просит перезапуск с причиной `package-moved` (пакет переименовывали) — это ожидаемо, состояние `enabled: true`.
- npm по-прежнему не подключён: ни одного `_authToken` в npmrc, вход через веб-логин не завершён. Публикация — единственное, что осталось.
