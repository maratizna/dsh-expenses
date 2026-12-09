/**
 * Economy half of the `dsh-expenses` bundle: budgets, cache hygiene, journal.
 *
 * Everything here is pure or file-local — no Cordis service, no network, and no
 * model call. The Host half owns the usage numbers and hands them in; this file
 * owns what a person configured and what the journal file looks like.
 *
 * The rule that shapes the whole module: **nothing here blocks or delays a model
 * request.** DSH freezes an Agent-loop request before `llm/stream` listeners see
 * it, so a plugin cannot rewrite `maxTokens` or veto a call. The honest levers
 * are therefore: read the numbers, warn early, keep a journal, and generate a
 * provider-config patch that the user applies themselves.
 *
 * @module dsh-expenses/economy
 */

import { appendFile, mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Settings format version; a mismatch keeps the file but normalises it. */
export const SETTINGS_VERSION = 1;

/**
 * The economy instruction shipped into `PROMPT.md`.
 *
 * It is a stable prefix on purpose (S6 of the instruction says the instruction
 * itself must not be rewritten mid-task), so the file has a fixed head and an
 * append-only tail. Numbers in the head come from `settings`, never from the
 * journal.
 */
export const ECONOMY_INSTRUCTION = [
	'# ЭКОНОМНЫЙ РЕЖИМ (v1.1) — коротко и по делу',
	'Цель: меньше токенов без потери качества. Приоритет: корректность > проверка > краткость.',
	'',
	'## Перед работой',
	'1. Не пересказывай задачу и предыдущие сообщения.',
	'2. Не хватает данных — один точный вопрос, потом стоп.',
	'3. Необратимое (удаление, деплой, траты) — сначала подтверждение.',
	'',
	'## Файлы',
	'4. Сначала поиск: glob/grep с узким шаблоном; читай диапазоном offset/limit.',
	'5. Правки — точечным edit, файл целиком не перезаписывай.',
	'6. Не перечитывай неизменённый файл и не печатай его содержимое без просьбы.',
	'',
	'## Инструменты',
	'7. Один точный вызов вместо серии пробных; независимые — одним батчем.',
	'8. Вывод команды ограничивай: tail/head, -First N, фильтр по тесту.',
	'9. Дорогое (полная сборка, весь тест-сьют, установка) — только с одной строкой зачем.',
	'',
	'## Кэш префикса (главное для экономии)',
	'10. Правила и инструкции в начале диалога не меняй по ходу задачи.',
	'11. Переменное (задача, файлы, результаты) — только после стабильной части.',
	'12. Не начинай промпт с даты, времени, случайных id — это ломает кэш.',
	'13. Реже меняй модель и набор инструкций: смена сбрасывает кэш.',
	'',
	'## Ответ',
	'14. Сразу результат, без вступления, извинений и похвалы вопросу.',
	'15. Структура: результат → 1–3 строки проверки → изменённые файлы.',
	'16. Код — только изменённые фрагменты с указанием файла и строк.',
	'17. Не объясняй очевидное и не расписывай альтернативы, если не просили.',
	'18. Задача длиннее 3 шагов — план ≤5 пунктов, затем выполнение.',
	'',
	'## Ошибки',
	'19. Ошибка → одна узкая диагностика, затем точечная правка.',
	'20. Тот же вызов с теми же аргументами не повторяй; два провала — смени подход или спроси.',
	'',
	'## Отчёт и отмена',
	'21. В конце: что сделано, чем проверено, что осталось.',
	'22. Скажи «полный режим» — правила приостанавливаются; прямые указания выше правил.',
].join('\n');

/** Marker that separates the regenerated head of `PROMPT.md` from the journal. */
export const JOURNAL_MARKER = '# Журнал запросов';

/** Optional cap for the append-only request log before it rolls over. */
const LOG_ROLL_BYTES = 5 * 1024 * 1024;

/**
 * The shipped defaults.
 *
 * `agent` is the ceiling the generated provider patch writes; the other three
 * task classes are guidance for a person and for the journal line label.
 * @returns {object} a fresh settings object.
 */
export function defaultSettings() {
	return {
		version: SETTINGS_VERSION,
		enabled: true,
		budget: { dailyUsd: 2, monthlyUsd: 40, warnAtPercent: 80, softStop: true },
		maxTokens: { chat: 1200, extract: 400, code: 4000, agent: 8000 },
		cache: { track: true, warnHitRateBelow: 0.5, warnPrefixZeroStreak: 3, ttlHours: 6, minInputTokens: 800 },
		alerts: { dailySpikeMultiplier: 3, showInPanel: true },
		log: { enabled: true, keepLines: 500 },
	};
}

/**
 * Bounds for one numeric setting.
 * @param {number} min - smallest accepted value.
 * @param {number} max - largest accepted value.
 * @param {boolean} integer - whether fractions are rejected.
 * @returns {{ min: number, max: number, integer: boolean }} the rule.
 */
function range(min, max, integer) {
	return { min, max, integer };
}

/**
 * The accepted shape of `settings.json`, one rule per leaf.
 *
 * Unknown keys are rejected rather than ignored: a typo that silently keeps a
 * stale budget is worse than a 400 that says which field is wrong.
 */
const SETTINGS_SHAPE = {
	version: { kind: 'const', value: SETTINGS_VERSION },
	/** Master switch: warnings and rules act only while this is true. */
	enabled: { kind: 'boolean' },
	budget: {
		dailyUsd: { kind: 'number', rule: range(0, 1e6, false) },
		monthlyUsd: { kind: 'number', rule: range(0, 1e6, false) },
		warnAtPercent: { kind: 'number', rule: range(1, 100, false) },
		softStop: { kind: 'boolean' },
	},
	maxTokens: {
		chat: { kind: 'number', rule: range(0, 1e7, true) },
		extract: { kind: 'number', rule: range(0, 1e7, true) },
		code: { kind: 'number', rule: range(0, 1e7, true) },
		agent: { kind: 'number', rule: range(0, 1e7, true) },
	},
	cache: {
		track: { kind: 'boolean' },
		warnHitRateBelow: { kind: 'number', rule: range(0, 1, false) },
		warnPrefixZeroStreak: { kind: 'number', rule: range(1, 50, true) },
		ttlHours: { kind: 'number', rule: range(0, 720, false) },
		minInputTokens: { kind: 'number', rule: range(0, 1e7, true) },
	},
	alerts: {
		dailySpikeMultiplier: { kind: 'number', rule: range(1, 50, false) },
		showInPanel: { kind: 'boolean' },
	},
	log: {
		enabled: { kind: 'boolean' },
		keepLines: { kind: 'number', rule: range(10, 5000, true) },
	},
};

/**
 * Deep-merge a patch into a copy of the defaults and validate every leaf.
 *
 * A partial object is the normal case: the panel patches one field at a time.
 * @param {unknown} patch - the submitted fragment (may be the whole document).
 * @param {object} [base] - the settings to merge onto; defaults when omitted.
 * @returns {{ settings: object, errors: Array<{ field: string, message: string }> }} the merged document and every complaint.
 */
export function validateSettings(patch, base) {
	const settings = structuredClone(base ?? defaultSettings());
	const errors = [];
	if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
		return { settings, errors: [{ field: '', message: 'settings must be an object' }] };
	}
	for (const [key, value] of Object.entries(patch)) {
		const branch = SETTINGS_SHAPE[key];
		if (branch === undefined) {
			errors.push({ field: key, message: 'unknown key' });
			continue;
		}
		if (branch.kind === 'const') {
			if (value !== branch.value) errors.push({ field: key, message: `expected ${String(branch.value)}` });
			continue;
		}
		// The master switch is a top-level boolean, not a section object.
		if (branch.kind === 'boolean') {
			if (typeof value !== 'boolean') errors.push({ field: key, message: 'expected a boolean' });
			else settings[key] = value;
			continue;
		}
		if (value === null || typeof value !== 'object' || Array.isArray(value)) {
			errors.push({ field: key, message: 'expected an object' });
			continue;
		}
		for (const [leaf, leafValue] of Object.entries(value)) {
			const rule = branch[leaf];
			if (rule === undefined) {
				errors.push({ field: `${key}.${leaf}`, message: 'unknown key' });
				continue;
			}
			const field = `${key}.${leaf}`;
			if (rule.kind === 'boolean') {
				if (typeof leafValue !== 'boolean') errors.push({ field, message: 'expected a boolean' });
				else settings[key][leaf] = leafValue;
				continue;
			}
			if (typeof leafValue !== 'number' || !Number.isFinite(leafValue)) {
				errors.push({ field, message: 'expected a number' });
				continue;
			}
			if (rule.rule.integer && !Number.isInteger(leafValue)) {
				errors.push({ field, message: 'expected an integer' });
				continue;
			}
			if (leafValue < rule.rule.min || leafValue > rule.rule.max) {
				errors.push({ field, message: `expected ${rule.rule.min}…${rule.rule.max}` });
				continue;
			}
			settings[key][leaf] = leafValue;
		}
	}
	return { settings, errors };
}

/**
 * Read `settings.json`, falling back to defaults.
 *
 * A corrupt file is not fatal: the panel keeps working and the summary reports
 * `settings-reset`, because a costing panel that refuses to open is worse than a
 * budget that returns to its default.
 * @param {string} file - absolute path.
 * @returns {Promise<{ settings: object, reset: boolean, error?: string }>} the settings in force.
 */
export async function loadSettingsFile(file) {
	try {
		const parsed = JSON.parse(await readFile(file, 'utf8'));
		const { settings, errors } = validateSettings(parsed);
		if (errors.length > 0) return { settings: defaultSettings(), reset: true, error: errors[0].message };
		return { settings, reset: false };
	} catch (error) {
		const missing = error?.code === 'ENOENT';
		return { settings: defaultSettings(), reset: missing !== true, error: missing === true ? undefined : String(error?.message ?? error) };
	}
}

/**
 * Write `settings.json` atomically.
 *
 * A half-written file would be read as corrupt on the next boot, so the bytes go
 * to a sibling temp file and are renamed into place.
 * @param {string} file - absolute path.
 * @param {object} settings - a validated document.
 * @returns {Promise<void>} fulfillment after the rename.
 */
export async function saveSettingsFile(file, settings) {
	await mkdir(dirname(file), { recursive: true });
	const temp = join(dirname(file), `.settings.${process.pid}.${Date.now()}.tmp`);
	await writeFile(temp, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
	await rename(temp, file);
}

/**
 * Two-digit padding.
 * @param {number} value - number.
 * @returns {string} padded text.
 */
function pad(value) {
	return String(value).padStart(2, '0');
}

/**
 * Local timestamp used by the journal and `PROMPT.md`.
 * @param {number} ms - epoch milliseconds.
 * @returns {string} `YYYY-MM-DD HH:mm` in the Host's zone.
 */
export function formatStamp(ms) {
	const date = new Date(ms);
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Human settings block for `PROMPT.md`.
 * @param {object} settings - the settings in force.
 * @returns {string} a few lines of prose, not JSON.
 */
export function renderSettingsSummary(settings) {
	const { budget, maxTokens, cache, log } = settings;
	return [
		'# Настройки расходов',
		settings.enabled === true
			? 'Состояние: ВКЛЮЧЕНО — бюджеты и кэш дают предупреждения, журнал пишется.'
			: 'Состояние: ОТКЛЮЧЕНО — отслеживание и журнал работают, предупреждения и правила не действуют.',
		`Бюджет: день $${budget.dailyUsd.toFixed(2)} (порог ${budget.warnAtPercent}%), месяц $${budget.monthlyUsd.toFixed(2)}`,
		`Max tokens (рекомендация): чат ${maxTokens.chat}, извлечение ${maxTokens.extract}, код ${maxTokens.code}, агент ${maxTokens.agent}`,
		`Кэш: отслеживать ${cache.track ? 'да' : 'нет'}, порог предупреждения ${Math.round(cache.warnHitRateBelow * 100)}%, `
			+ `нестабильность после ${cache.warnPrefixZeroStreak} запросов с нулём, пауза «кэш истёк» ${cache.ttlHours} ч`,
		`Журнал: ${log.enabled ? 'включён' : 'выключен'}, строк в файле ${log.keepLines}`,
		'',
		'Правило: плагин ничего не блокирует и не меняет провайдера. Бюджет — это предупреждение, '
			+ 'max tokens применяется только вручную через сгенерированный патч.',
	].join('\n');
}

/**
 * One journal line, in the format the instruction asks for.
 * @param {object} entry - one priced request.
 * @param {string} entry.at - timestamp of the request.
 * @param {string} entry.session - Session id.
 * @param {string} entry.model - `provider/model`.
 * @param {number} entry.hit - cache-read tokens.
 * @param {number} entry.miss - uncached input tokens.
 * @param {number} entry.out - output tokens.
 * @param {number} entry.usd - estimated cost in USD.
 * @param {string} [entry.task] - task label.
 * @param {string} [entry.note] - short marker, e.g. `hit=0`.
 * @returns {string} one markdown list line.
 */
export function formatJournalLine(entry) {
	const usd = entry.usd >= 0.01 ? entry.usd.toFixed(4) : entry.usd.toFixed(6);
	const parts = [
		`- ${entry.at}`,
		`session=${entry.session}`,
		`model=${entry.model}`,
		`in=${entry.hit + entry.miss} hit=${entry.hit} miss=${entry.miss} out=${entry.out}`,
		`cost=$${usd}`,
		`task=${entry.task ?? 'chat'}`,
	];
	if (entry.note !== undefined && entry.note !== '') parts.push(`note=${entry.note}`);
	return parts.join(' | ');
}

/**
 * Assemble `PROMPT.md`: stable instruction head, settings, then the journal.
 * @param {object} settings - the settings in force.
 * @param {ReadonlyArray<string>} journalLines - the newest lines to show, oldest first.
 * @returns {string} the whole file.
 */
export function renderPromptDocument(settings, journalLines) {
	return [
		ECONOMY_INSTRUCTION,
		'',
		renderSettingsSummary(settings),
		'',
		JOURNAL_MARKER,
		'Пишется автоматически, только дописывание снизу; шапка перегенерируется при изменении настроек.',
		'',
		...journalLines,
		'',
	].join('\n');
}

/**
 * Read the journal section of `PROMPT.md` back.
 *
 * The head is regenerated, the tail is never lost: this is what keeps the
 * append-only promise while settings change.
 * @param {string} file - absolute path to `PROMPT.md`.
 * @returns {Promise<Array<string>>} journal lines, oldest first.
 */
export async function readPromptJournal(file) {
	try {
		const text = await readFile(file, 'utf8');
		const at = text.indexOf(JOURNAL_MARKER);
		if (at < 0) return [];
		const tail = text.slice(at + JOURNAL_MARKER.length);
		return tail.split('\n').filter((line) => line.startsWith('- '));
	} catch {
		return [];
	}
}

/**
 * Append one line to a file, creating its directory first.
 * @param {string} file - absolute path.
 * @param {string} line - one line without a trailing newline.
 * @returns {Promise<void>} fulfillment after the write.
 */
async function appendLine(file, line) {
	await mkdir(dirname(file), { recursive: true });
	await appendFile(file, `${line}\n`, 'utf8');
}

/**
 * Append one request record to the log and to `PROMPT.md`.
 *
 * The log rolls over at a fixed size so a long-lived profile cannot fill the
 * disk; `PROMPT.md` is trimmed on the next settings write instead, which keeps
 * this path to two appends.
 * @param {object} paths - `{ promptPath, logPath }`.
 * @param {object} entry - the journal entry.
 * @param {object} settings - the settings in force.
 * @returns {Promise<{ line: string }>} the appended line.
 */
export async function appendJournal(paths, entry, settings) {
	const line = formatJournalLine(entry);
	if (settings.log.enabled !== true) return { line };
	await appendLine(paths.logPath, line);
	try {
		const info = await stat(paths.logPath);
		if (info.size > LOG_ROLL_BYTES) await rename(paths.logPath, `${paths.logPath}.1`);
	} catch {
		// A missing file after the append cannot happen; a failed stat is harmless.
	}
	await appendLine(paths.promptPath, line);
	return { line };
}

/**
 * Replace the `PROMPT.md` head while keeping the journal tail.
 * @param {object} paths - `{ promptPath, logPath }`.
 * @param {object} settings - the settings in force.
 * @returns {Promise<{ lines: number }>} how many journal lines were kept.
 */
export async function rewritePrompt(paths, settings) {
	const all = await readPromptJournal(paths.promptPath);
	const kept = all.slice(-Math.max(10, settings.log.keepLines));
	await mkdir(dirname(paths.promptPath), { recursive: true });
	await writeFile(paths.promptPath, renderPromptDocument(settings, kept), 'utf8');
	return { lines: kept.length };
}

/**
 * Tail of the request log, for the panel preview.
 * @param {string} file - absolute path to `requests.log`.
 * @param {number} count - how many lines to return.
 * @returns {Promise<Array<string>>} newest last.
 */
export async function readJournalTail(file, count) {
	try {
		const text = await readFile(file, 'utf8');
		const lines = text.split('\n').filter((line) => line.startsWith('- '));
		return lines.slice(-count);
	} catch {
		return [];
	}
}

/**
 * Mean of a list, ignoring non-finite entries.
 * @param {ReadonlyArray<number>} values - numbers.
 * @returns {number} the mean, or 0 when empty.
 */
export function mean(values) {
	let sum = 0;
	let count = 0;
	for (const value of values) {
		if (!Number.isFinite(value)) continue;
		sum += value;
		count += 1;
	}
	return count === 0 ? 0 : sum / count;
}

/**
 * Median of a list.
 * @param {ReadonlyArray<number>} values - numbers.
 * @returns {number} the median, or 0 when empty.
 */
export function median(values) {
	const sorted = values.filter((value) => Number.isFinite(value)).sort((left, right) => left - right);
	if (sorted.length === 0) return 0;
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * Cache metrics over one set of request samples.
 *
 * `hit` is cache-read input, `miss` is uncached input plus cache writes — the
 * three prices DSH logs separately, so the ratio is exactly what the provider
 * billed rather than an estimate.
 * @param {ReadonlyArray<{ hit: number, miss: number, t: number }>} samples - request samples.
 * @returns {{ requests: number, hit: number, miss: number, hitRate: number, cachedPrefix: number, prefixZeros: number }} the metrics.
 */
export function cacheStatsOf(samples) {
	let hit = 0;
	let miss = 0;
	let cached = 0;
	let cachedCount = 0;
	for (const sample of samples) {
		hit += sample.hit ?? 0;
		miss += sample.miss ?? 0;
		if ((sample.hit ?? 0) > 0) {
			cached += sample.hit;
			cachedCount += 1;
		}
	}
	const total = hit + miss;
	return {
		requests: samples.length,
		hit,
		miss,
		hitRate: total === 0 ? 0 : hit / total,
		cachedPrefix: cachedCount === 0 ? 0 : Math.round(cached / cachedCount),
		prefixZeros: samples.filter((sample) => (sample.hit ?? 0) === 0).length,
	};
}

/**
 * Compare today's spend against the recent daily average.
 * @param {ReadonlyArray<number>} dailyUsd - spend per complete day, newest last.
 * @param {number} todayUsd - spend so far today.
 * @param {number} multiplier - how many times the average counts as a spike.
 * @returns {{ average: number, ratio: number, spike: boolean }} the comparison.
 */
export function spikeOf(dailyUsd, todayUsd, multiplier) {
	const average = mean(dailyUsd);
	const ratio = average === 0 ? 0 : todayUsd / average;
	return { average, ratio, spike: dailyUsd.length >= 3 && average > 0 && todayUsd > average * multiplier };
}

/**
 * Linear projection of a period's spend from the part already spent.
 * @param {number} spent - spend so far in the period.
 * @param {number} elapsedMs - milliseconds elapsed in the period.
 * @param {number} periodMs - full period length in milliseconds.
 * @returns {number} projected spend, or 0 when the period has not started.
 */
export function projectSpend(spent, elapsedMs, periodMs) {
	if (!(elapsedMs > 0) || !(periodMs > 0)) return spent;
	return (spent / Math.min(1, elapsedMs / periodMs));
}

/**
 * Budget warnings, worst first.
 * @param {object} input - `{ todayUsd, monthUsd, settings, dailyUsd, todayProjected, monthProjected }`.
 * @returns {Array<object>} warnings with `code`, `text`, `severity`.
 */
export function budgetWarnings(input) {
	const warnings = [];
	const { budget } = input.settings;
	const dailyPercent = budget.dailyUsd > 0 ? (input.todayUsd / budget.dailyUsd) * 100 : 0;
	const monthPercent = budget.monthlyUsd > 0 ? (input.monthUsd / budget.monthlyUsd) * 100 : 0;
	if (budget.dailyUsd > 0) {
		if (dailyPercent >= 100) {
			warnings.push({ code: 'budget-day-over', severity: 3, text: `Дневной бюджет превышен: ${dailyPercent.toFixed(0)}% от $${budget.dailyUsd.toFixed(2)}` });
		} else if (dailyPercent >= budget.warnAtPercent) {
			warnings.push({ code: 'budget-day-warn', severity: 2, text: `Дневной бюджет израсходован на ${dailyPercent.toFixed(0)}%` });
		}
		if (input.todayProjected > budget.dailyUsd && dailyPercent > 30) {
			warnings.push({ code: 'budget-day-forecast', severity: 2, text: `Прогноз на день: $${input.todayProjected.toFixed(2)} — больше лимита` });
		}
	}
	if (budget.monthlyUsd > 0) {
		if (monthPercent >= 100) {
			warnings.push({ code: 'budget-month-over', severity: 3, text: `Месячный бюджет превышен: ${monthPercent.toFixed(0)}% от $${budget.monthlyUsd.toFixed(2)}` });
		} else if (monthPercent >= budget.warnAtPercent) {
			warnings.push({ code: 'budget-month-warn', severity: 2, text: `Месячный бюджет израсходован на ${monthPercent.toFixed(0)}%` });
		}
		if (input.monthProjected > budget.monthlyUsd && monthPercent > 20) {
			warnings.push({ code: 'budget-month-forecast', severity: 1, text: `Прогноз на месяц: $${input.monthProjected.toFixed(2)}` });
		}
	}
	const spike = spikeOf(input.dailyUsd, input.todayUsd, input.settings.alerts.dailySpikeMultiplier);
	if (spike.spike && input.settings.alerts.showInPanel) {
		warnings.push({
			code: 'spend-spike',
			severity: 2,
			text: `Расход сегодня в ${spike.ratio.toFixed(1)}× выше среднего ($${spike.average.toFixed(2)}/день)`,
		});
	}
	return warnings.sort((left, right) => right.severity - left.severity);
}

/**
 * Quote a YAML scalar when it needs it.
 * @param {unknown} value - scalar.
 * @returns {string} the serialized scalar.
 */
function yamlScalar(value) {
	if (value === null) return 'null';
	if (typeof value === 'boolean' || typeof value === 'number') return String(value);
	const text = String(value);
	return /^[A-Za-z0-9._@/+-]+$/u.test(text) ? text : `'${text.replaceAll("'", "''")}'`;
}

/**
 * Serialize plain config JSON as YAML lines.
 *
 * Only what a provider entry holds is supported — scalars, maps, and arrays of
 * scalars or maps — which is exactly what the generated patch touches.
 * @param {unknown} value - JSON value.
 * @param {number} indent - leading spaces.
 * @returns {Array<string>} YAML lines without the trailing newline.
 */
export function yamlLines(value, indent = 0) {
	const prefix = ' '.repeat(indent);
	if (Array.isArray(value)) {
		if (value.length === 0) return [`${prefix}[]`];
		const lines = [];
		for (const item of value) {
			if (item !== null && typeof item === 'object') {
				const nested = yamlLines(item, indent + 2);
				lines.push(`${prefix}- ${nested[0].trimStart()}`);
				lines.push(...nested.slice(1));
			} else {
				lines.push(`${prefix}- ${yamlScalar(item)}`);
			}
		}
		return lines;
	}
	if (value !== null && typeof value === 'object') {
		const entries = Object.entries(value);
		if (entries.length === 0) return [`${prefix}{}`];
		const lines = [];
		for (const [key, child] of entries) {
			if (child !== null && typeof child === 'object' && (!Array.isArray(child) || child.length > 0)) {
				lines.push(`${prefix}${key}:`);
				lines.push(...yamlLines(child, indent + 2));
			} else if (Array.isArray(child)) {
				lines.push(`${prefix}${key}: []`);
			} else {
				lines.push(`${prefix}${key}: ${yamlScalar(child)}`);
			}
		}
		return lines;
	}
	return [`${prefix}${yamlScalar(value)}`];
}

/**
 * Longest-common-subsequence line diff.
 * @param {ReadonlyArray<string>} before - old lines.
 * @param {ReadonlyArray<string>} after - new lines.
 * @returns {Array<{ kind: ' '|'-'|'+', text: string }>} operations in order.
 */
function diffLines(before, after) {
	const rows = before.length;
	const cols = after.length;
	const table = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
	for (let i = rows - 1; i >= 0; i -= 1) {
		for (let j = cols - 1; j >= 0; j -= 1) {
			table[i][j] = before[i] === after[j]
				? table[i + 1][j + 1] + 1
				: Math.max(table[i + 1][j], table[i][j + 1]);
		}
	}
	const operations = [];
	let i = 0;
	let j = 0;
	while (i < rows && j < cols) {
		if (before[i] === after[j]) {
			operations.push({ kind: ' ', text: before[i] });
			i += 1;
			j += 1;
		} else if (table[i + 1][j] >= table[i][j + 1]) {
			operations.push({ kind: '-', text: before[i] });
			i += 1;
		} else {
			operations.push({ kind: '+', text: after[j] });
			j += 1;
		}
	}
	while (i < rows) {
		operations.push({ kind: '-', text: before[i] });
		i += 1;
	}
	while (j < cols) {
		operations.push({ kind: '+', text: after[j] });
		j += 1;
	}
	return operations;
}

/**
 * Render a unified diff with three lines of context.
 * @param {ReadonlyArray<string>} before - old lines.
 * @param {ReadonlyArray<string>} after - new lines.
 * @param {{ from: string, to: string }} headers - file labels.
 * @returns {string} the diff text, or an empty string when nothing changed.
 */
export function renderUnifiedDiff(before, after, headers) {
	const operations = diffLines(before, after);
	const changed = operations.some((operation) => operation.kind !== ' ');
	if (!changed) return '';
	const hunks = [];
	let index = 0;
	while (index < operations.length) {
		if (operations[index].kind === ' ') {
			index += 1;
			continue;
		}
		const start = Math.max(0, index - 3);
		let end = index;
		while (end < operations.length && (end - index < 3 || operations[end].kind !== ' ')) end += 1;
		const stop = Math.min(operations.length, end + 3);
		hunks.push(operations.slice(start, stop));
		index = stop;
	}
	const lines = [`--- ${headers.from}`, `+++ ${headers.to}`];
	for (const hunk of hunks) {
		let oldStart = 0;
		let newStart = 0;
		for (const operation of hunk) {
			if (operation.kind !== '+') oldStart += 1;
			if (operation.kind !== '-') newStart += 1;
		}
		const oldCount = hunk.filter((operation) => operation.kind !== '+').length;
		const newCount = hunk.filter((operation) => operation.kind !== '-').length;
		const context = hunk.find((operation) => operation.kind === ' ');
		lines.push(`@@ -${Math.max(1, oldStart)},${oldCount} +${Math.max(1, newStart)},${newCount} @@${context === undefined ? '' : ''}`);
		for (const operation of hunk) lines.push(`${operation.kind}${operation.text}`);
	}
	return lines.join('\n');
}

/**
 * Build the provider patch the panel only ever shows as text.
 *
 * The proposal is written against the real config keys of the DeepSeek account
 * provider: top-level `maxTokens` is the ceiling every call inherits, and
 * `modelOverrides[model].maxTokens` narrows one model. The diff is computed from
 * the live configuration, so the user sees the exact edit, including the fact
 * that nothing is applied here.
 * @param {object} input - `{ entryName, entryId, current, proposed, path }`.
 * @returns {{ diff: string, snippet: string, changed: boolean }} the patch text.
 */
export function buildProviderPatch(input) {
	const before = [`- id: ${input.entryId}`, `  name: '${input.entryName}'`, '  config:', ...yamlLines(input.current, 4)];
	const after = [`- id: ${input.entryId}`, `  name: '${input.entryName}'`, '  config:', ...yamlLines(input.proposed, 4)];
	return {
		diff: renderUnifiedDiff(before, after, { from: `a/${input.path}`, to: `b/${input.path}` }),
		snippet: after.join('\n'),
		changed: before.join('\n') !== after.join('\n'),
	};
}

/**
 * Merge the two config layers the config editor reports.
 *
 * `override` wins over `inherited`; arrays are replaced whole, which is how the
 * Loader itself reads them.
 * @param {Record<string, unknown>} inherited - inherited layer.
 * @param {Record<string, unknown>} override - explicit profile layer.
 * @returns {Record<string, unknown>} the effective config.
 */
export function mergeConfigLayers(inherited, override) {
	const merge = (left, right) => {
		if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return right;
		if (Array.isArray(left) || Array.isArray(right)) return right;
		const out = { ...left };
		for (const [key, value] of Object.entries(right)) {
			out[key] = key in out ? merge(out[key], value) : value;
		}
		return out;
	};
	return merge(inherited ?? {}, override ?? {});
}

/**
 * Paths of the files this module owns.
 * @param {string} storageDir - the plugin's storage directory.
 * @returns {{ settingsPath: string, promptPath: string, logPath: string }} absolute paths.
 */
export function economyPaths(storageDir) {
	return {
		settingsPath: join(storageDir, 'settings.json'),
		promptPath: join(storageDir, 'PROMPT.md'),
		logPath: join(storageDir, 'requests.log'),
	};
}
