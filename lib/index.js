/**
 * Host half of the `dsh-expenses` bundle.
 *
 * It owns what the browser cannot compute on its own: the token, request and
 * tool-call totals of every Session, split per model and per calendar day,
 * folded from the committed Session log, plus the prices that turn those counts
 * into roubles.
 *
 * Nothing here calls a model. Prices come from three plain-HTTP sources — the
 * ApiMira billing API, the public DeepSeek price page, and the Central Bank of
 * Russia for USD/RUB — and the user can override any rate by hand, so the
 * estimate never depends on a provider being reachable.
 *
 * A price is always the price that was in force **on the day of the operation**,
 * never a single rate applied to the whole history: providers change their
 * tariffs, and DeepSeek additionally charges peak and off-peak rates.
 *
 * @module dsh-expenses
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import {
	appendJournal,
	buildProviderPatch,
	budgetWarnings,
	cacheStatsOf,
	defaultSettings,
	ECONOMY_INSTRUCTION,
	economyPaths,
	formatStamp,
	loadSettingsFile,
	median,
	mergeConfigLayers,
	projectSpend,
	readJournalTail,
	rewritePrompt,
	saveSettingsFile,
	validateSettings,
} from './economy.js';
import {
	ACCOUNTS_VERSION,
	accountIdOf,
	accountRatesFor,
	accountsPathOf,
	dealFor,
	defaultAccounts,
	loadAccountsFile,
	normalizeAccounts,
	purseOf,
	saveAccountsFile,
	summarizeAccount,
} from './accounts.js';

/** Sessions folded per request batch before yielding. */
const FOLD_BATCH = 8;
/** Route the browser panel reads usage through. */
const API_PATH = '/dsh-expenses/api/v1/usage';
/** Route for the tariff document alone. */
const TARIFF_PATH = '/dsh-expenses/api/v1/tariff';
/** Route that refreshes prices from the public sources. */
const REFRESH_PATH = '/dsh-expenses/api/v1/refresh';
/** Route that stores the user's date corrections for a Session. */
const META_PATH = '/dsh-expenses/api/v1/session-meta';
/** Route that prices one Session alone, for the composer's usage receipt. */
const SESSION_PATH = '/dsh-expenses/api/v1/session';
/** Route that pins the purchase rate the user actually paid. */
const FX_PATH = '/dsh-expenses/api/v1/fx';
/** Route that answers the whole statistics panel in one read. */
const STATS_PATH = '/dsh-expenses/api/v1/stats';
/** Route that answers one Session's request timeline. */
const HISTORY_PATH = '/dsh-expenses/api/v1/history';
/** Route that answers what each turn of a Session cost, for the chat feed. */
const TURNS_PATH = '/dsh-expenses/api/v1/turns';
/** Route that reads and patches the economy settings. */
const SETTINGS_PATH = '/dsh-expenses/api/v1/settings';
/** Route that answers budgets, cache hygiene, and warnings. */
const SUMMARY_PATH = '/dsh-expenses/api/v1/summary';
/** Route that appends one request record from an external caller. */
const JOURNAL_PATH = '/dsh-expenses/api/v1/requests';
/** Route that renders the provider patch without applying it. */
const PATCH_PATH = '/dsh-expenses/api/v1/max-tokens-patch';
/** Route that reads and patches the accounts document. */
const ACCOUNTS_PATH = '/dsh-expenses/api/v1/accounts';
/** Route that reports OpenCode Go's live limits, monthly cycle and curve. */
const GO_USAGE_PATH = '/dsh-expenses/api/v1/go-usage';
/** OpenCode Go's published usage endpoint: 5-hour, weekly and monthly windows. */
const GO_USAGE_API = 'https://opencode.ai/inference/go/v1/usage';
/** How long a live answer from that endpoint is reused. */
const GO_USAGE_TTL_MS = 60000;
/**
 * The vendor's published allowance per model, in list-priced dollars per month.
 *
 * A subscription is not one multiplier: the same fee buys  of GLM-5.3 and
 *  of DeepSeek V4 Pro, so the value has to be read model by model. The list
 * is keyed by the letters of the name, which survives the punctuation and the
 * version digits a model id adds ("DeepSeek V4.1 Flash 1017" / deepseek-v4.1-flash).
 *
 * Source: https://opencode.ai/ru/console/go#limits, read on 2026-12-03.
 */
const GO_ALLOWANCES = new Map([
	['kimi k3', 15],
	['gemini 4 argon', 15],
	['qwen3.8 max', 15],
	['grok 4.7', 15],
	['step 5', 15],
	['qwen4 max', 15],
	['kimi k3.1 pro', 60],
	['deepseek v4 pro', 15],
	['hy4 preview', 30],
	['gpt-5.6 luna', 15],
	['glm-5.3', 200],
	['hy4', 60],
	['minimax-m3', 60],
	['mimo-v2.6-pro', 15],
	['claude haiku 5.5', 15],
	['minimax m3.1 flash', 20],
	['gpt-6 luna', 15],
	['hy3', 60],
	['qwen3.7 plus', 60],
	['qwen3.8 flash', 30],
	['glm-5.3-flash', 60],
	['longcat-2.5', 60],
	['mimo-v2.6-flash', 60],
	['deepseek v4.1 flash 1017', 100],
	['muse spark 1.2 contributor', 60],
	['muse spark 1.3 contributor', 60],
	['hy4 flash', 100],
].map(([name, usd]) => [name.replace(/[^a-z0-9]+/gu, ''), usd]));

/** The letters of a name, so punctuation and spacing never decide a match. */
function allowanceKeyOf(text) {
	return String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/gu, '');
}

/**
 * The published allowance for one model, matched by the longest name that fits.
 *
 * A model id is a shortened vendor name (`deepseek-v4.1-flash` for "DeepSeek
 * V4.1 Flash 1017"), so a plain equality test would miss it: the longest key
 * that prefixes the id wins, which also keeps `glm-5.3-flash` apart from `glm-5.3`.
 * @param {string} model - full model id, `provider/model`.
 * @returns {number | undefined} list-priced dollars per month, when published.
 */
function allowanceFor(model) {
	const key = allowanceKeyOf(bareNameOf(model));
	let best = null;
	for (const [sig, usd] of GO_ALLOWANCES) {
		if (sig !== key && key.startsWith(sig) !== true && sig.startsWith(key) !== true) continue;
		// An id that starts with the published name is the better read: the vendor
		// name usually carries extra version digits ("DeepSeek V4.1 Flash 1017")
		// that the id drops, while the reverse happens only for shortened ids.
		const rank = sig === key ? 3 : key.startsWith(sig) ? 2 : 1;
		if (best !== null && (rank < best.rank || (rank === best.rank && sig.length <= best.sig.length))) continue;
		best = { sig, usd, rank };
	}
	return best === null ? undefined : best.usd;
}

/** A model id without its provider prefix. */
function bareNameOf(model) {
	const text = String(model ?? '');
	const cut = text.indexOf('/');
	return cut > 0 ? text.slice(cut + 1) : text;
}
/** Recompute every account's deal from what its models actually consumed this month. */
const ACCOUNTS_DEAL_PATH = '/dsh-expenses/api/v1/accounts-actualize';
/** Cache format version; a mismatch discards the file instead of trusting it. */
const SESSION_CACHE_VERSION = 8;
/** ApiMira's own billing ledger: one record per operation, with the price charged. */
const APIMIRA_USAGE = 'https://apimira.com/v1/account/usage';
/** DeepSeek's published price table, including peak and off-peak rows. */
const DEEPSEEK_PRICING = 'https://api-docs.deepseek.com/quick_start/pricing/';
/** Public per-model price catalogue, used only when nothing better exists. */
const MODELS_DEV = 'https://models.dev/api.json';
/** Public USD/RUB reference rate for today. */
const CBR_RATE = 'https://www.cbr-xml-daily.ru/daily_json.js';
/** Public USD/RUB reference rate for one past day. */
const CBR_ARCHIVE = 'https://www.cbr-xml-daily.ru/archive';
/** DeepSeek peak windows, as `[fromHour, toHour)` in UTC, Monday to Friday. */
const PEAK_WINDOWS = [[1, 4], [6, 10]];

/**
 * External tools that open one Session per request.
 *
 * From the user's side such a tool is a single conversation, but its traffic is
 * logged as one Session per request, each named after the raw prompt. A cost
 * report that lists them rows a machine's traffic instead of a chat, so the
 * members fold into one chat row that can still be expanded to the requests.
 */
const CHAT_GROUPS = [
	{
		key: 'opendesign',
		title: 'OpenDesign AI',
		match: (id, title) => id.startsWith('od-') || title.includes('open_design_prompt_bundle'),
	},
];
/** Response headers for every route answer. */
const ROUTE_HEADERS = {
	'cache-control': 'no-store',
	'content-type': 'application/json; charset=utf-8',
};

/**
 * Answer one request with JSON.
 * @param {import('node:http').ServerResponse} response - response to write.
 * @param {number} status - HTTP status code.
 * @param {unknown} payload - JSON-serializable body.
 */
function sendJson(response, status, payload) {
	response.writeHead(status, ROUTE_HEADERS);
	response.end(JSON.stringify(payload));
}

/**
 * Whether a request may mutate state.
 *
 * An absent `Origin` is allowed: the Desktop build's proxy strips it, and a
 * non-browser client can forge it anyway. A present `Origin` must name this
 * listener, and `Host` must be loopback or this listener, because `Host` is the
 * one header a DNS-rebinding page cannot forge.
 * @param {import('node:http').IncomingMessage} request - incoming request.
 * @param {string} origin - this deployment's own origin.
 * @returns {boolean} true when the request may mutate state.
 */
function sameOrigin(request, origin) {
	let own;
	try {
		own = new URL(origin);
	} catch {
		return false;
	}
	const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/iu;
	const host = request.headers.host;
	if (host !== undefined && !loopback.test(host) && host !== own.host) return false;
	if (request.headers['sec-fetch-site'] === 'cross-site') return false;
	const requestOrigin = request.headers.origin;
	if (requestOrigin === undefined) return true;
	try {
		const parsed = new URL(requestOrigin);
		if (parsed.origin === origin) return true;
		// Chrome 151+ drops the port from loopback Origins on same-origin POSTs.
		return parsed.port === '' && parsed.hostname === own.hostname && loopback.test(own.hostname);
	} catch {
		return false;
	}
}

/**
 * Read and parse a bounded JSON request body.
 * @param {import('node:http').IncomingMessage} request - request to read.
 * @returns {Promise<any>} parsed body.
 */
async function readJsonBody(request) {
	const chunks = [];
	let size = 0;
	for await (const chunk of request) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		size += buffer.length;
		if (size > 256 * 1024) throw new Error('request body too large');
		chunks.push(buffer);
	}
	const text = Buffer.concat(chunks).toString('utf8');
	return text.length === 0 ? {} : JSON.parse(text);
}

/**
 * Coerce a reported token count into a non-negative finite number.
 * @param {unknown} value - reported value.
 * @returns {number} the count, or zero.
 */
function numberOrZero(value) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Coerce a per-million price.
 * @param {unknown} value - submitted value.
 * @returns {number} a finite non-negative price, capped so a typo cannot overflow.
 */
function priceOrZero(value) {
	const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
	return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 1e7) : 0;
}

/**
 * Round to six decimal places, which is finer than any provider bills.
 * @param {number} value - raw amount.
 * @returns {number} rounded amount.
 */
function round6(value) {
	return Math.round(value * 1e6) / 1e6;
}

/**
 * Read the model a `model/selection` or `request/header` event committed.
 *
 * A Session records `model/selection` when the user picks a model and
 * `request/header` for the route a request actually used, which is the only
 * trace a resumed or seeded Session leaves behind.
 * @param {{ type: string, data: any }} event - candidate event.
 * @returns {string | null} `provider/model`, or null when the event names none.
 */
function modelOfEvent(event) {
	let config;
	if (event.type === 'model/selection') config = event.data;
	else if (event.type === 'request/header') config = event.data?.header?.config;
	if (config === undefined || config === null) return null;
	const provider = typeof config.provider === 'string' ? config.provider : '';
	const model = typeof config.model === 'string' ? config.model : '';
	if (model.length === 0) return null;
	return provider.length === 0 ? model : `${provider}/${model}`;
}

/**
 * Local calendar day of one timestamp, in the Host's own zone.
 *
 * The panel groups by this key rather than by a Session's `createdAt`, because
 * a Session that runs for days spends most of its tokens after the day it began.
 * @param {unknown} ms - event timestamp.
 * @returns {string} `YYYY-MM-DD` in local time.
 */
function dayOf(ms) {
	const date = new Date(typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now());
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Whether one instant falls in a DeepSeek peak window.
 *
 * DeepSeek halves its rate outside 01:00–04:00 and 06:00–10:00 UTC on weekdays.
 * Chinese public holidays are also off-peak, but no public feed lists them, so
 * this errs toward the higher rate on those days rather than inventing a date.
 * @param {number} ms - event timestamp.
 * @returns {boolean} true when the peak rate applies.
 */
function isPeak(ms) {
	const date = new Date(ms);
	const weekday = date.getUTCDay();
	if (weekday === 0 || weekday === 6) return false;
	const hour = date.getUTCHours();
	return PEAK_WINDOWS.some(([from, to]) => hour >= from && hour < to);
}

/**
 * An empty token set, split the way providers bill it.
 * @returns {{ hit: number, miss: number, out: number }} zeroed counters.
 */
function emptyTokens() {
	return { hit: 0, miss: 0, out: 0 };
}

/**
 * Add one token set into another.
 * @param {{ hit: number, miss: number, out: number }} target - accumulator.
 * @param {{ hit: number, miss: number, out: number }} source - addend.
 * @returns {void}
 */
function addTokens(target, source) {
	target.hit += source.hit;
	target.miss += source.miss;
	target.out += source.out;
}

/**
 * Fold one Session log into usage, per model and per calendar day.
 *
 * Tokens are kept in three buckets because providers charge three prices: a
 * cache hit is billed far below a cache miss, and collapsing them would inflate
 * the estimate by roughly the cache discount. Peak and off-peak halves are kept
 * apart for the same reason — DeepSeek charges double inside its peak windows.
 *
 * Totals come from the same per-`turn:step` samples the token meter folds, so a
 * retried attempt replaces its own earlier sample instead of counting twice.
 * @param {ReadonlyArray<{ type: string, time?: number, data: any }>} events - committed events.
 * @returns {{ total: object, byModel: Array<object>, days: Array<object> }} folded usage.
 */
function foldUsage(events) {
	/** Running model selection, so each request lands on the model that served it. */
	let current = 'unknown';
	/** Per-`turn:step` sample already counted, so a retry replaces rather than adds. */
	const sampleKey = new Map();
	/** Per-model accumulators in first-seen order. */
	const models = new Map();
	/** Per-calendar-day totals, so "today" counts events, not Sessions. */
	const dailyByDay = new Map();
	let lastActivity = 0;
	/** How many prompts the user actually sent, which is what makes a Session real. */
	let userMessages = 0;
	/** Turns the log opened: what a person calls one exchange. */
	let turns = 0;
	/**
	 * One record per model request.
	 *
	 * The panel can then draw a timeline and a histogram without re-reading the
	 * Session log, and a retry replaces its own record instead of counting twice.
	 */
	const samples = [];
	/** Where one `turn:step` sample sits in `samples`. */
	const sampleAt = new Map();

	/**
	 * The per-model accumulator for one model key.
	 * @param {string} key - `provider/model`.
	 * @returns {object} the bucket.
	 */
	const bucketFor = (key) => {
		let bucket = models.get(key);
		if (bucket === undefined) {
			bucket = {
				model: key,
				peak: emptyTokens(),
				off: emptyTokens(),
				modelRequests: 0,
				toolCalls: 0,
				days: new Map(),
			};
			models.set(key, bucket);
		}
		return bucket;
	};

	/**
	 * The per-model, per-day accumulator.
	 * @param {object} bucket - the model bucket.
	 * @param {number} time - event timestamp.
	 * @returns {object} the day bucket.
	 */
	const modelDayFor = (bucket, time) => {
		const day = dayOf(time);
		let daily = bucket.days.get(day);
		if (daily === undefined) {
			daily = { day, peak: emptyTokens(), off: emptyTokens(), modelRequests: 0, toolCalls: 0 };
			bucket.days.set(day, daily);
		}
		return daily;
	};

	/**
	 * The whole-Session day accumulator.
	 * @param {number} time - event timestamp.
	 * @returns {object} the day bucket.
	 */
	const dayTotalFor = (time) => {
		const day = dayOf(time);
		let total = dailyByDay.get(day);
		if (total === undefined) {
			total = { day, peak: emptyTokens(), off: emptyTokens(), modelRequests: 0, toolCalls: 0 };
			dailyByDay.set(day, total);
		}
		return total;
	};

	for (const event of events) {
		const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0;
		if (time > lastActivity) lastActivity = time;
		if (event.type === 'user/message') userMessages += 1;
		if (event.type === 'turn/start') turns += 1;
		if (event.type === 'model/selection' || event.type === 'request/header') {
			const next = modelOfEvent(event);
			if (next !== null) current = next;
			continue;
		}
		const peak = isPeak(time);
		if (event.type === 'tool/call') {
			const bucket = bucketFor(current);
			const day = modelDayFor(bucket, time);
			bucket.toolCalls += 1;
			day.toolCalls += 1;
			dayTotalFor(time).toolCalls += 1;
			continue;
		}
		if (event.type !== 'assistant/message') continue;
		const bucket = bucketFor(current);
		const modelDay = modelDayFor(bucket, time);
		const dayTotal = dayTotalFor(time);
		bucket.modelRequests += 1;
		modelDay.modelRequests += 1;
		dayTotal.modelRequests += 1;
		const usage = event.data?.usage;
		if (usage === undefined || usage === null) continue;
		// `inputTokens` is uncached input; a cache write is billed as a miss.
		const sample = {
			hit: numberOrZero(usage.cacheReadTokens),
			miss: numberOrZero(usage.inputTokens) + numberOrZero(usage.cacheWriteTokens),
			out: numberOrZero(usage.outputTokens),
		};
		const key = `${event.data.turn}:${event.data.step}`;
		const previous = sampleKey.get(key);
		sampleKey.set(key, { ...sample, model: current, peak, time });
		// Keep one record per request; a retry overwrites its predecessor, which
		// is what makes the timeline agree with the totals.
		const record = {
			t: time,
			model: current,
			hit: sample.hit,
			miss: sample.miss,
			out: sample.out,
			peak,
			turn: typeof event.data.turn === 'number' ? event.data.turn : -1,
		};
		const at = sampleAt.get(key);
		if (at === undefined) {
			sampleAt.set(key, samples.length);
			samples.push(record);
		} else {
			samples[at] = record;
		}
		const delta = {
			hit: sample.hit - (previous === undefined ? 0 : previous.hit),
			miss: sample.miss - (previous === undefined ? 0 : previous.miss),
			out: sample.out - (previous === undefined ? 0 : previous.out),
		};
		// A retry may switch models or cross a peak boundary mid-step; undo the
		// sample from wherever it was counted before applying the new one.
		if (previous !== undefined && (previous.hit !== 0 || previous.miss !== 0 || previous.out !== 0)) {
			const oldBucket = bucketFor(previous.model);
			const oldDay = modelDayFor(oldBucket, previous.time);
			const oldHalf = previous.peak ? 'peak' : 'off';
			oldBucket[oldHalf].hit -= previous.hit;
			oldBucket[oldHalf].miss -= previous.miss;
			oldBucket[oldHalf].out -= previous.out;
			oldDay[oldHalf].hit -= previous.hit;
			oldDay[oldHalf].miss -= previous.miss;
			oldDay[oldHalf].out -= previous.out;
			const oldTotal = dayTotalFor(previous.time);
			oldTotal[oldHalf].hit -= previous.hit;
			oldTotal[oldHalf].miss -= previous.miss;
			oldTotal[oldHalf].out -= previous.out;
		}
		const half = peak ? 'peak' : 'off';
		addTokens(bucket[half], delta);
		addTokens(modelDay[half], delta);
		addTokens(dayTotal[half], delta);
	}

	/** Collapse the two halves of one model bucket into reported totals. */
	const summarize = (bucket) => {
		const hit = bucket.peak.hit + bucket.off.hit;
		const miss = bucket.peak.miss + bucket.off.miss;
		const out = bucket.peak.out + bucket.off.out;
		return {
			model: bucket.model,
			cacheHitTokens: hit,
			cacheMissTokens: miss,
			inputTokens: hit + miss,
			outputTokens: out,
			modelRequests: bucket.modelRequests,
			toolCalls: bucket.toolCalls,
			peak: { ...bucket.peak },
			off: { ...bucket.off },
		};
	};

	const byModel = [];
	for (const bucket of models.values()) {
		const summary = summarize(bucket);
		if (summary.inputTokens === 0 && summary.outputTokens === 0
			&& summary.modelRequests === 0 && summary.toolCalls === 0) continue;
		byModel.push({
			...summary,
			days: [...bucket.days.values()].map((day) => ({
				day: day.day,
				peak: { ...day.peak },
				off: { ...day.off },
				modelRequests: day.modelRequests,
				toolCalls: day.toolCalls,
			})),
		});
	}
	const totals = byModel.reduce((sum, bucket) => {
		sum.cacheHitTokens += bucket.cacheHitTokens;
		sum.cacheMissTokens += bucket.cacheMissTokens;
		sum.outputTokens += bucket.outputTokens;
		sum.modelRequests += bucket.modelRequests;
		sum.toolCalls += bucket.toolCalls;
		return sum;
	}, { cacheHitTokens: 0, cacheMissTokens: 0, outputTokens: 0, modelRequests: 0, toolCalls: 0 });
	return {
		total: {
			...totals,
			inputTokens: totals.cacheHitTokens + totals.cacheMissTokens,
			lastActivity,
			userMessages,
			turns,
		},
		byModel,
		samples,
		days: [...dailyByDay.values()].map((day) => ({
			day: day.day,
			peak: { ...day.peak },
			off: { ...day.off },
			modelRequests: day.modelRequests,
			toolCalls: day.toolCalls,
		})),
	};
}

/**
 * Attribute usage that predates the first `model/selection` to the Session's model.
 *
 * A log records the selection event only when the model is chosen or changed, so
 * a Session that never re-selected starts its usage under an unknown key. Those
 * tokens still belong to the model the Session actually ran on, and leaving them
 * unattributed would silently drop them from the estimate.
 * @param {Array<object>} byModel - per-model buckets, mutated in place.
 * @param {string | null} sessionModel - the model the Session ended up on.
 * @returns {Array<object>} the buckets, with the unknown one folded in.
 */
function attributeUnknown(byModel, sessionModel) {
	const unknown = byModel.find((bucket) => bucket.model === 'unknown');
	if (unknown === undefined || sessionModel === null) return byModel;
	const rest = byModel.filter((bucket) => bucket !== unknown);
	const target = rest.find((bucket) => bucket.model === sessionModel);
	if (target === undefined) {
		rest.push({ ...unknown, model: sessionModel });
		return rest;
	}
	target.cacheHitTokens += unknown.cacheHitTokens;
	target.cacheMissTokens += unknown.cacheMissTokens;
	target.inputTokens += unknown.inputTokens;
	target.outputTokens += unknown.outputTokens;
	target.modelRequests += unknown.modelRequests;
	target.toolCalls += unknown.toolCalls;
	addTokens(target.peak, unknown.peak);
	addTokens(target.off, unknown.off);
	for (const day of unknown.days ?? []) {
		const existing = (target.days ?? []).find((entry) => entry.day === day.day);
		if (existing === undefined) {
			target.days = [...(target.days ?? []), day];
			continue;
		}
		addTokens(existing.peak, day.peak);
		addTokens(existing.off, day.off);
		existing.modelRequests += day.modelRequests;
		existing.toolCalls += day.toolCalls;
	}
	return rest;
}

/**
 * Read the model a Session last selected from its own events.
 * @param {ReadonlyArray<{ type: string, data: any }>} events - committed events.
 * @returns {string | null} `provider/model`, or null when never selected.
 */
function selectedModel(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type !== 'model/selection' && event.type !== 'request/header') continue;
		const model = modelOfEvent(event);
		if (model !== null) return model;
	}
	return null;
}

/**
 * Read the title a Session last committed, falling back to its first prompt.
 * @param {ReadonlyArray<{ type: string, data: any }>} events - committed events.
 * @returns {string | null} short title text, or null when the log has none.
 */
function sessionTitle(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type !== 'session/title') continue;
		const title = typeof event.data?.title === 'string' ? event.data.title.trim() : '';
		if (title.length > 0) return title;
		break;
	}
	for (const event of events) {
		if (event.type !== 'user/message') continue;
		const message = event.data?.message;
		const blocks = Array.isArray(message?.content) ? message.content : [];
		const text = blocks
			.filter((block) => block?.type === 'text' && typeof block.text === 'string')
			.map((block) => block.text)
			.join(' ')
			.replace(/\s+/gu, ' ')
			.trim();
		if (text.length > 0) return text.length > 120 ? `${text.slice(0, 120)}…` : text;
	}
	return null;
}

/**
 * Normalize a model id so catalogue keys and log ids can meet.
 *
 * The catalogues use bare ids (`deepseek-v4-pro`) while a Session records
 * `provider/model`, so matching compares the last path segment with separators
 * and case removed.
 * @param {string} id - model id from either side.
 * @returns {string} comparison key.
 */
function modelKey(id) {
	const tail = String(id).split('/').pop() ?? '';
	return tail.toLowerCase().replace(/[^a-z0-9.]/gu, '');
}

/**
 * Read the USD-per-million rates a `models.dev` entry publishes.
 * @param {any} entry - one catalogue entry.
 * @returns {{ hit: number, miss: number, out: number } | null} USD rates, or null.
 */
function modelsDevRates(entry) {
	const cost = entry?.cost;
	if (cost === undefined || cost === null) return null;
	const miss = Number.parseFloat(String(cost.input ?? ''));
	const out = Number.parseFloat(String(cost.output ?? ''));
	const hit = Number.parseFloat(String(cost.cache_read ?? cost.cacheRead ?? ''));
	if (!Number.isFinite(miss) && !Number.isFinite(out)) return null;
	return {
		miss: Number.isFinite(miss) ? miss : 0,
		out: Number.isFinite(out) ? out : 0,
		hit: Number.isFinite(hit) ? hit : 0,
	};
}

/**
 * Fetch a document with a short timeout and a few retries.
 *
 * These sources sit behind CDNs that intermittently refuse a connection, so one
 * failure says nothing about availability. Retrying with a growing pause turns
 * that into a slow success instead of an empty price list.
 * @param {string} url - address to read.
 * @param {{ timeoutMs?: number, attempts?: number, headers?: Record<string, string> }} [options] - budget, tries, extra headers.
 * @returns {Promise<string>} response body.
 */
async function fetchText(url, options = {}) {
	const timeoutMs = options.timeoutMs ?? 20000;
	const attempts = options.attempts ?? 3;
	let lastError;
	for (let attempt = 1; attempt <= attempts; attempt += 1) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeoutMs);
		try {
			const response = await fetch(url, {
				signal: controller.signal,
				headers: { accept: 'application/json, text/html', 'user-agent': 'dsh-expenses', ...options.headers },
			});
			if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
			return await response.text();
		} catch (error) {
			lastError = error;
			if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
		} finally {
			clearTimeout(timer);
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Fetch and parse a JSON document.
 * @param {string} url - address to read.
 * @param {object} [options] - forwarded to {@link fetchText}.
 * @returns {Promise<any>} parsed body.
 */
async function fetchJson(url, options) {
	return JSON.parse(await fetchText(url, options));
}

/**
 * Find the ApiMira key this profile is already configured with.
 *
 * The harness keeps provider keys in the profile's credential store rather than
 * in the process environment, so the key is read from there — the plugin must
 * reuse the existing credential, never ask for a new one.
 * @returns {Promise<string | null>} the key, or null when none is configured.
 */
async function apimiraKey() {
	const fromEnv = process.env.ANT_LING_API_KEY;
	if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim();
	const home = process.env.DSH_HOME ?? join(homedir(), '.dsh');
	for (const candidate of [
		join(home, '.credentials.yaml'),
		join(home, 'profiles', process.env.DSH_PROFILE ?? 'desktop', '.credentials.yaml'),
	]) {
		let text;
		try {
			text = await readFile(candidate, 'utf8');
		} catch {
			continue;
		}
		// The file is a small flat YAML: `refs:` maps an env name to its secret.
		const match = text.match(/^\s*ANT_LING_API_KEY:\s*(\S+)\s*$/mu);
		if (match !== null) {
			const key = match[1].replace(/^["']|["']$/gu, '').trim();
			if (key.length > 0) return key;
		}
	}
	return null;
}

/**
 * Find the OpenCode Go key this profile is already configured with.
 *
 * Same credential the Go provider itself uses, never a new one: the key is
 * looked up in the environment first and then in the profile's YAML store.
 * @returns {Promise<string | null>} the key, or null when none is configured.
 */
async function opencodeGoKey() {
	const fromEnv = process.env.OPENCODE_GO_API_KEY;
	if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim();
	const home = process.env.DSH_HOME ?? join(homedir(), '.dsh');
	for (const candidate of [
		join(home, '.credentials.yaml'),
		join(home, 'profiles', process.env.DSH_PROFILE ?? 'desktop', '.credentials.yaml'),
	]) {
		let text;
		try {
			text = await readFile(candidate, 'utf8');
		} catch {
			continue;
		}
		const match = text.match(/^\s*OPENCODE_GO_API_KEY:\s*(\S+)\s*$/mu);
		if (match !== null) {
			const key = match[1].replace(/^["']|["']$/gu, '').trim();
			if (key.length > 0) return key;
		}
	}
	return null;
}

/**
 * Read every ApiMira operation from its billing ledger.
 *
 * This is the authoritative source: each record carries the price actually
 * charged for that operation, so a tariff change mid-history is reproduced
 * exactly instead of approximated with today's rate.
 * @param {(message: string) => void} onError - receives a readable failure.
 * @returns {Promise<Array<any>>} ledger records, newest first.
 */
async function apimiraUsage(onError) {
	const key = await apimiraKey();
	if (key === null) {
		onError('ApiMira: не найден ключ ANT_LING_API_KEY в профиле');
		return [];
	}
	const headers = { authorization: `Bearer ${key}` };
	const all = [];
	for (let page = 0; page < 60; page += 1) {
		let payload;
		try {
			payload = await fetchJson(`${APIMIRA_USAGE}?limit=100&page=${page}`, { headers, timeoutMs: 30000 });
		} catch (error) {
			onError(`ApiMira: ${error instanceof Error ? error.message : String(error)}`);
			break;
		}
		const data = Array.isArray(payload?.data) ? payload.data : [];
		all.push(...data);
		if (data.length === 0 || payload?.has_more !== true) break;
	}
	return all;
}

/**
 * Turn ApiMira ledger records into a dated price history per model.
 *
 * Each record states the three unit prices it was billed at, so collapsing
 * consecutive identical prices leaves the exact points where the tariff moved.
 * @param {Array<any>} records - ledger records.
 * @returns {Record<string, Array<{ at: number, hit: number, miss: number, out: number }>>} history per model id.
 */
function apimiraHistory(records) {
	const byModel = new Map();
	for (const record of records) {
		const model = typeof record?.model === 'string' ? record.model : '';
		const at = Date.parse(String(record?.created_at ?? ''));
		if (model === '' || !Number.isFinite(at)) continue;
		const miss = Number.parseFloat(String(record?.price_input_usd_per_1m_tokens ?? ''));
		const hit = Number.parseFloat(String(record?.price_cached_input_usd_per_1m_tokens ?? ''));
		const out = Number.parseFloat(String(record?.price_output_usd_per_1m_tokens ?? ''));
		if (!Number.isFinite(miss) && !Number.isFinite(out)) continue;
		let list = byModel.get(model);
		if (list === undefined) {
			list = [];
			byModel.set(model, list);
		}
		list.push({
			at,
			hit: Number.isFinite(hit) ? hit : 0,
			miss: Number.isFinite(miss) ? miss : 0,
			out: Number.isFinite(out) ? out : 0,
		});
	}
	const history = {};
	for (const [model, list] of byModel) {
		list.sort((left, right) => left.at - right.at);
		const points = [];
		for (const entry of list) {
			const previous = points[points.length - 1];
			if (previous !== undefined && previous.hit === entry.hit
				&& previous.miss === entry.miss && previous.out === entry.out) continue;
			points.push(entry);
		}
		if (points.length > 0) history[model] = points;
	}
	return history;
}

/**
 * Parse DeepSeek's published price table out of its documentation page.
 *
 * The page renders one row per model with an off-peak and a peak figure for
 * cache hit, cache miss, and output. Parsing keeps the built-in table honest:
 * when DeepSeek changes a price, the next refresh follows the page.
 * @param {string} html - fetched page.
 * @returns {Record<string, object> | null} rates per family, or null when unreadable.
 */
function parseDeepSeekPricing(html) {
	const text = html.replace(/<[^>]+>/gu, '|').replace(/&nbsp;/gu, ' ').replace(/\s+/gu, ' ');
	const num = '\\$([0-9.]+)';
	const row = (label) => {
		const pattern = new RegExp(`${label}\\|*\\(?[^|]*\\)?\\|*OFF-PEAK\\|*${num}\\|*${num}\\|*PEAK\\|*${num}\\|*${num}`, 'iu');
		const match = text.match(pattern);
		if (match === null) return null;
		return {
			offPeak: { first: Number.parseFloat(match[1]), second: Number.parseFloat(match[2]) },
			peak: { first: Number.parseFloat(match[3]), second: Number.parseFloat(match[4]) },
		};
	};
	const hitRow = row('1M INPUT TOKENS.{0,40}CACHE HIT');
	const missRow = row('1M INPUT TOKENS.{0,40}CACHE MISS');
	const outRow = row('1M OUTPUT TOKENS');
	if (hitRow === null || missRow === null || outRow === null) return null;
	const families = {};
	const define = (family, index) => {
		families[family] = {
			hit: { off: hitRow.offPeak[index === 0 ? 'first' : 'second'], peak: hitRow.peak[index === 0 ? 'first' : 'second'] },
			miss: { off: missRow.offPeak[index === 0 ? 'first' : 'second'], peak: missRow.peak[index === 0 ? 'first' : 'second'] },
			out: { off: outRow.offPeak[index === 0 ? 'first' : 'second'], peak: outRow.peak[index === 0 ? 'first' : 'second'] },
		};
	};
	define('flash', 0);
	define('pro', 1);
	for (const family of Object.values(families)) {
		for (const [kind, pair] of Object.entries(family)) {
			if (!Number.isFinite(pair.off) || !Number.isFinite(pair.peak)) return null;
			if (kind === 'hit' && pair.off <= 0) return null;
		}
	}
	return families;
}

/**
 * The DeepSeek table as published on the pricing page, used before a refresh.
 * @type {Record<string, object>}
 */
const DEEPSEEK_FALLBACK = {
	flash: {
		hit: { off: 0.003, peak: 0.006 },
		miss: { off: 0.15, peak: 0.3 },
		out: { off: 0.6, peak: 1.2 },
	},
	pro: {
		hit: { off: 0.022, peak: 0.044 },
		miss: { off: 0.66, peak: 1.32 },
		out: { off: 1.98, peak: 3.96 },
	},
};

/**
 * Read the USD and CNY quotations the Central Bank published for one day.
 *
 * A weekend or holiday has no quotation of its own, so the walk goes backwards
 * until it finds the last published one — which is the rate actually in force.
 * Both currencies come from the same document, so one request serves both.
 * @param {string} day - `YYYY-MM-DD`.
 * @param {Record<string, number>} usdMap - resolved USD rates, filled in place.
 * @param {Record<string, number>} cnyMap - resolved CNY rates, filled in place.
 * @param {(message: string) => void} onError - receives a readable failure.
 * @returns {Promise<{ usd: number, cny: number }>} the rates, each 0 when unreadable.
 */
async function cbrQuoteFor(day, usdMap, cnyMap, onError) {
	if (usdMap[day] !== undefined && cnyMap[day] !== undefined) {
		return { usd: usdMap[day], cny: cnyMap[day] };
	}
	const date = new Date(`${day}T12:00:00Z`);
	// A quotation is published on trading days only, so a weekend or holiday is
	// expected to 404. Walking a short distance back covers the gap; going
	// further would only cost time on a day that never had a quotation.
	for (let back = 0; back < 4; back += 1) {
		const probe = new Date(date.getTime() - back * 86400000);
		const key = dayOf(probe.getTime());
		if (usdMap[key] !== undefined && cnyMap[key] !== undefined) {
			return { usd: usdMap[key], cny: cnyMap[key] };
		}
		const path = `${probe.getUTCFullYear()}/${String(probe.getUTCMonth() + 1).padStart(2, '0')}/${String(probe.getUTCDate()).padStart(2, '0')}`;
		try {
			const payload = await fetchJson(`${CBR_ARCHIVE}/${path}/daily_json.js`, { attempts: 1, timeoutMs: 8000 });
			// The Bank quotes some currencies per 10 or 100 units, so a nominal of
			// more than one has to be divided out before comparing.
			const unit = (code) => {
				const entry = payload?.Valute?.[code];
				const nominal = Number.parseFloat(String(entry?.Nominal ?? '1'));
				const value = Number.parseFloat(String(entry?.Value ?? ''));
				if (!Number.isFinite(value) || !Number.isFinite(nominal) || nominal <= 0) return 0;
				const perUnit = value / nominal;
				return Number.isFinite(perUnit) && perUnit > 0 && perUnit < 10000 ? perUnit : 0;
			};
			const usd = unit('USD');
			const cny = unit('CNY');
			if (usd > 0 && usd < 1000) usdMap[key] = usd;
			if (cny > 0 && cny < 1000) cnyMap[key] = cny;
			if (usd > 0 && cny > 0) return { usd, cny };
			if (usd > 0) return { usd, cny: cnyMap[key] ?? 0 };
		} catch {
			// 404 on a non-trading day is expected; walk to the previous one.
		}
	}
	onError(`ЦБ РФ: нет курса на ${day}`);
	return { usd: usdMap[day] ?? 0, cny: cnyMap[day] ?? 0 };
}

/**
 * Host half: fold every Session once, then price it with the stored tariff.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 */
export function apply(ctx) {
	/** Fold results keyed by Session id, each tagged with the sequence it covers. */
	const cache = new Map();
	/** Session records seen by the last panel payload, so a single lookup is cheap. */
	const knownHeaders = new Map();
	/** One fold shared by every payload, so a second view does not refold the same Sessions. */
	const fold = { at: 0, value: null, flight: null, stale: true };
	/** The last listing the composer receipt saw, reused for a few seconds. */
	const headerList = { at: 0, records: [] };
	/** Day keys already probed for a CBR quotation, so a holiday is not re-fetched. */
	const fxTried = new Set();
	/** Serializes tariff writes so two panel saves cannot interleave. */
	let saving = Promise.resolve();
	/** Serializes cache-file writes, and coalesces a burst into one flush. */
	let cacheDirty = false;
	let cacheWriting = null;
	/** This plugin's own storage directory under the DSH home that owns the profile. */
	const storageDir = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'storages', 'dsh-expenses');
	/** Tariff document path. */
	const tariffPath = join(storageDir, 'tariff.json');
	/** Folded-usage cache, so a restart does not re-read every Session log. */
	const cachePath = join(storageDir, 'sessions.json');
	/** Settings, request log, and the generated prompt live beside the caches. */
	const economy = economyPaths(storageDir);
	/** Accounts document: who prepaid for which provider's tokens, and at what rate. */
	const accountsPath = accountsPathOf(storageDir);
	/** Accounts in force; replaced atomically on every successful save. */
	let accounts = defaultAccounts();
	/** Whether the stored accounts could not be trusted at load time. */
	let accountsReset = false;
	/** Why the accounts had to be dropped, for the panel to say so. */
	let accountsError = '';
	/** Serializes accounts writes so two panel saves cannot interleave. */
	let accountsSaving = Promise.resolve();
	/** OpenCode Go's last live answer: usage object, fetch time and its age. */
	const goUsageCache = { at: 0, usage: null, updatedAt: 0 };
	/** Provider and model catalogue, asked of the `llm` service once in a while. */
	const catalogCache = { at: 0, providers: [] };
	/** Economy settings in force; replaced atomically on every successful save. */
	let settings = defaultSettings();
	/** Whether the stored settings could not be trusted at load time. */
	let settingsReset = false;
	/** Why the settings had to be reset, for the panel to say so. */
	let settingsError = '';
	/** Model route last seen per Session, so a journal line names the right one. */
	const journalModel = new Map();
	/** `sessionId:turn:step` already journalled, so a retry is not written twice. */
	const journalSeen = new Set();
	/** Journal lines waiting for their file write. */
	const journalPending = [];
	/** Serializes journal appends so two requests cannot interleave. */
	let journalWriting = null;
	/** Context window per model route, asked of the adapter once. */
	const contextWindows = new Map();

	/**
	 * The stored pricing state.
	 *
	 * - `manual` is what the user typed: roubles per million, always wins.
	 * - `apimira` is the dated history from the billing ledger, in USD.
	 * - `deepseek` is the published table, split by peak and off-peak, in USD.
	 * - `catalogue` is the `models.dev` fallback, in USD.
	 * - `fx` is USD/RUB per calendar day.
	 * - `meta` holds the user's date corrections per Session.
	 * @type {object}
	 */
	let tariff = {
		manual: {},
		apimira: {},
		deepseek: null,
		deepseekAt: 0,
		catalogue: {},
		fx: {},
		cnyRub: {},
		fxManual: {},
		meta: {},
		usdRub: 0,
		usdRubAt: 0,
	};
	/** Last refresh diagnosis, so the panel can say what happened. */
	let refreshedAt = 0;

	// Read the stored files right away rather than from an effect: the panel can
	// request the payload in the same tick the plugin mounts, and a load that
	// finished later would replace the tariff object and discard rates the
	// payload had already resolved.
	let ready = Promise.all([loadTariff(), loadSessionCache(), loadEconomy(), loadAccounts(), loadGoUsageCache()]).catch(() => {});

	/**
	 * Load the accounts document.
	 *
	 * A missing file is the normal state before anyone describes an account: the
	 * panel then prices every model from the tariff alone, which is exactly what
	 * it did before accounts existed.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function loadAccounts() {
		const loaded = await loadAccountsFile(accountsPath);
		accounts = loaded.document;
		accountsReset = loaded.reset;
		accountsError = loaded.error ?? '';
	}

	/**
	 * Load the last OpenCode Go limits answer saved to disk.
	 *
	 * A missing file only means the panel asks the vendor on first use; a saved
	 * one keeps the widget populated even while the vendor is unreachable.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function loadGoUsageCache() {
		try {
			const parsed = JSON.parse(await readFile(join(storageDir, 'go-usage.json'), 'utf8'));
			if (parsed !== null && typeof parsed === 'object' && parsed.usage !== undefined) {
				goUsageCache.usage = parsed.usage;
				goUsageCache.updatedAt = numberOrZero(parsed.updatedAt);
			}
		} catch {
			// No saved answer yet.
		}
	}

	/**
	 * Load the economy settings and refresh the generated prompt.
	 *
	 * A missing file is normal on first run. The prompt is rewritten from the
	 * settings in force while its journal tail is preserved, so the append-only
	 * part of the file never loses a line.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function loadEconomy() {
		const loaded = await loadSettingsFile(economy.settingsPath);
		settings = loaded.settings;
		settingsReset = loaded.reset === true;
		settingsError = loaded.error ?? '';
		try {
			await rewritePrompt(economy, settings);
		} catch (error) {
			settingsError = String(error?.message ?? error);
		}
	}

	/**
	 * Queue one journal line.
	 *
	 * The write path is serialized and fire-and-forget: a journal that cannot be
	 * written must never delay the turn that produced the record.
	 * @param {object} entry - one formatted journal record.
	 * @returns {void}
	 */
	function enqueueJournal(entry) {
		journalPending.push(entry);
		if (journalWriting !== null) return;
		journalWriting = (async () => {
			try {
				while (journalPending.length > 0) {
					const next = journalPending.shift();
					await appendJournal(economy, next, settings);
				}
			} catch {
				// A journal that cannot be written only lacks lines; the panel still
				// has the folds, and the next turn tries again.
			} finally {
				journalWriting = null;
			}
		})();
	}

	/**
	 * Load the persisted fold cache.
	 *
	 * Reading a Session log means replay-validating and parsing every event,
	 * including the stream chunks an Assistant message carries, so the fold is
	 * expensive and the answer only changes when the log does. Keeping the result
	 * on disk makes a restart nearly instant instead of re-reading every log.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function loadSessionCache() {
		try {
			const parsed = JSON.parse(await readFile(cachePath, 'utf8'));
			if (parsed?.version !== SESSION_CACHE_VERSION) return;
			for (const [id, entry] of Object.entries(parsed.sessions ?? {})) {
				if (entry === null || typeof entry !== 'object') continue;
				if (!Number.isFinite(entry.seq) || entry.row === undefined) continue;
				cache.set(id, { seq: entry.seq, row: entry.row });
			}
		} catch {
			// A missing or unreadable cache is empty: every Session folds again.
		}
	}

	/**
	 * Persist the fold cache, coalescing concurrent requests into one write.
	 * @returns {Promise<void>} fulfillment after the write settles.
	 */
	function flushSessionCache() {
		cacheDirty = true;
		if (cacheWriting !== null) return cacheWriting;
		cacheWriting = (async () => {
			// Yield once so a burst of folds produces a single file write.
			await new Promise((resolve) => setTimeout(resolve, 250));
			while (cacheDirty) {
				cacheDirty = false;
				const sessions = {};
				for (const [id, entry] of cache) sessions[id] = entry;
				try {
					await mkdir(dirname(cachePath), { recursive: true });
					await writeFile(cachePath, JSON.stringify({
						version: SESSION_CACHE_VERSION,
						savedAt: Date.now(),
						sessions,
					}), 'utf8');
				} catch {
					// A cache write that fails is harmless: the next load recomputes.
				}
			}
			cacheWriting = null;
		})();
		return cacheWriting;
	}

	/**
	 * The sequence number a Session's projections cover, used as a change stamp.
	 *
	 * The harness maintains the `tokenUsage` projection and its cache without
	 * this plugin's help, so the stamp is available far more cheaply than the log
	 * itself. For an attached Session the in-memory projection is authoritative;
	 * for any other Session the persisted checkpoint is, and a cold Session that
	 * the checkpoint lags cannot gain events anyway.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} live - the attached Session, when there is one.
	 * @param {any} header - the Session header.
	 * @returns {number | null} the stamp, or null when no projection is readable.
	 */
	function seqOf(ctxOf, live, header) {
		const projections = ctxOf.get('sessionProjections');
		if (live !== undefined && projections !== undefined) {
			try {
				const snapshot = projections.snapshot(live, ['tokenUsage']);
				const seq = snapshot?.asOfSeq;
				if (Number.isFinite(seq)) return seq;
			} catch {
				// Fall through to the persisted checkpoint.
			}
		}
		const cacheOf = ctxOf.get('sessionProjectionCache');
		if (cacheOf !== undefined) {
			try {
				const snapshot = cacheOf.cachedSnapshot(header, ['tokenUsage']);
				const seq = snapshot?.asOfSeq;
				if (Number.isFinite(seq)) return seq;
			} catch {
				// No usable stamp; the caller falls back to reading the log.
			}
		}
		return null;
	}

	/**
	 * Load the tariff once at mount; a missing or malformed document is empty.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function loadTariff() {
		try {
			const parsed = JSON.parse(await readFile(tariffPath, 'utf8'));
			const manual = {};
			for (const [model, rate] of Object.entries(parsed?.manual ?? {})) {
				manual[model] = {
					hit: priceOrZero(rate?.hit),
					miss: priceOrZero(rate?.miss),
					out: priceOrZero(rate?.out),
				};
			}
			// A document written before the split kept one rouble rate per model;
			// treat it as the cache-miss price so the estimate stays comparable.
			for (const [model, rate] of Object.entries(parsed?.rates ?? {})) {
				if (manual[model] !== undefined) continue;
				manual[model] = { hit: 0, miss: priceOrZero(rate?.input), out: priceOrZero(rate?.output) };
			}
			tariff = {
				manual,
				apimira: parsed?.apimira ?? {},
				deepseek: parsed?.deepseek ?? null,
				deepseekAt: Number.isFinite(parsed?.deepseekAt) ? parsed.deepseekAt : 0,
				catalogue: parsed?.catalogue ?? {},
				fx: parsed?.fx ?? {},
				cnyRub: parsed?.cnyRub ?? {},
				fxManual: parsed?.fxManual ?? {},
				meta: parsed?.meta ?? {},
				usdRub: priceOrZero(parsed?.usdRub),
				usdRubAt: Number.isFinite(parsed?.usdRubAt) ? parsed.usdRubAt : 0,
			};
			refreshedAt = Number.isFinite(parsed?.refreshedAt) ? parsed.refreshedAt : 0;
		} catch {
			tariff = {
				manual: {}, apimira: {}, deepseek: null, deepseekAt: 0,
				catalogue: {}, fx: {}, cnyRub: {}, fxManual: {}, meta: {},
				usdRub: 0, usdRubAt: 0,
			};
		}
	}

	/**
	 * Persist the current tariff document.
	 * @returns {Promise<void>} fulfillment after the write.
	 */
	async function writeTariff() {
		await mkdir(dirname(tariffPath), { recursive: true });
		await writeFile(tariffPath, JSON.stringify({ ...tariff, refreshedAt }), 'utf8');
	}

	/**
	 * Give every day that carries usage a USD/RUB rate, once.
	 *
	 * Without memoization a day the Bank never quoted — a weekend, a holiday, or
	 * a date in a probe streak — would be re-fetched on every panel load, which
	 * is exactly what made loading slow. A day with no quotation inherits the
	 * most recent earlier rate, because the rouble does not move while the
	 * exchange is closed, and the tariff cache is persisted so a restart does not
	 * repeat the work.
	 * @param {Set<string>} days - `YYYY-MM-DD` days that need a rate.
	 * @param {(message: string) => void} onError - receives a readable failure.
	 * @returns {Promise<void>} fulfillment after the attempt.
	 */
	async function fillFx(days, onError) {
		const todayKey = dayOf(Date.now());
		let changed = false;
		if (tariff.usdRub > 0 && tariff.fx[todayKey] === undefined) {
			tariff.fx[todayKey] = tariff.usdRub;
			changed = true;
		}
		const queue = [];
		for (const day of days) {
			const complete = tariff.fx[day] !== undefined && tariff.cnyRub[day] !== undefined;
			if (complete || fxTried.has(day)) continue;
			fxTried.add(day);
			queue.push(day);
		}
		// Three at a time: enough to overlap latency, few enough to stay polite.
		let found = 0;
		for (let index = 0; index < queue.length; index += 3) {
			// A source that has refused several dates is down, not slow; stop
			// probing so one bad network day cannot stall a panel load.
			if (index >= 6 && found === 0) break;
			const batch = queue.slice(index, index + 3);
			await Promise.all(batch.map(async (day) => {
				const quote = await cbrQuoteFor(day, tariff.fx, tariff.cnyRub, onError);
				if (quote.usd > 0) {
					tariff.fx[day] = quote.usd;
					changed = true;
					found += 1;
				}
				if (quote.cny > 0) {
					tariff.cnyRub[day] = quote.cny;
					changed = true;
				}
			}));
		}
		const knownDays = Object.keys(tariff.fx).sort();
		for (const day of days) {
			if (tariff.fx[day] === undefined) {
				let fallback = tariff.usdRub;
				for (const candidate of knownDays) if (candidate <= day) fallback = tariff.fx[candidate];
				if (fallback > 0) {
					tariff.fx[day] = fallback;
					changed = true;
				}
			}
			if (tariff.cnyRub[day] === undefined) {
				const knownCny = Object.keys(tariff.cnyRub).sort();
				let fallback = 0;
				for (const candidate of knownCny) if (candidate <= day) fallback = tariff.cnyRub[candidate];
				if (fallback > 0) {
					tariff.cnyRub[day] = fallback;
					changed = true;
				}
			}
		}
		// Persist whenever this pass touched the map: an unpersisted rate would be
		// re-fetched on the next start, which is what made loading slow.
		if (changed || queue.length > 0) void saving.then(writeTariff).catch(() => {});
	}

	/**
	 * Pin the rouble-per-dollar rate the user actually bought credit at.
	 *
	 * The pin is dated rather than global, because the next purchase may cost a
	 * different number of roubles and that must not rewrite the bills already
	 * settled. `apply` chooses the reach: `today` pins from today onward and
	 * leaves history alone, `all` restates every day at the new price, and
	 * `reset` drops the pins so the Central Bank quotations apply again.
	 * @param {any} body - `{ rate, apply }`.
	 * @returns {Promise<object>} the stored pins.
	 */
	function saveFxRate(body) {
		const apply = typeof body?.apply === 'string' ? body.apply : 'today';
		let fxManual = { ...(tariff.fxManual ?? {}) };
		if (apply === 'reset') {
			fxManual = {};
		} else {
			const rate = priceOrZero(body?.rate);
			if (rate === 0) throw new Error('rate required');
			if (apply === 'all') {
				// A single price for the whole history: pin it from the earliest day
				// the panel knows, so every bucket resolves to it.
				const days = [...Object.keys(tariff.fx ?? {}), ...Object.keys(tariff.meta ?? {})].sort();
				const earliest = days[0] ?? dayOf(Date.now());
				fxManual = { [earliest]: rate };
			} else {
				fxManual[dayOf(Date.now())] = rate;
			}
		}
		const next = { ...tariff, fxManual };
		const run = saving.then(async () => {
			tariff = next;
			await writeTariff();
		});
		saving = run.catch(() => {});
		return run.then(() => ({ ...tariff.fxManual }));
	}

	/**
	 * Apply a browser-submitted manual tariff and persist it.
	 * @param {any} body - submitted rates.
	 * @returns {Promise<object>} the applied tariff.
	 */
	function saveTariff(body) {
		const manual = {};
		for (const [model, rate] of Object.entries(body?.manual ?? body?.rates ?? {})) {
			if (typeof model !== 'string' || model.length === 0) continue;
			manual[model] = {
				hit: priceOrZero(rate?.hit),
				miss: priceOrZero(rate?.miss ?? rate?.input),
				out: priceOrZero(rate?.out ?? rate?.output),
			};
		}
		const next = { ...tariff, manual };
		const run = saving.then(async () => {
			tariff = next;
			await writeTariff();
		});
		saving = run.catch(() => {});
		return run.then(() => ({ ...tariff }));
	}

	/**
	 * Store the user's own creation and last-use dates for one Session.
	 *
	 * These are presentation overrides: they move a row in the table without
	 * rewriting the Session log, which the harness owns.
	 * @param {any} body - `{ sessionId, createdAt?, lastActivity? }` as epoch milliseconds.
	 * @returns {Promise<object>} the stored overrides.
	 */
	function saveMeta(body) {
		const id = typeof body?.sessionId === 'string' ? body.sessionId : '';
		if (id === '') throw new Error('sessionId required');
		const entry = {};
		for (const key of ['createdAt', 'lastActivity']) {
			const value = body?.[key];
			if (value === null) {
				entry[key] = null;
				continue;
			}
			const parsed = typeof value === 'number' ? value : Date.parse(String(value ?? ''));
			if (Number.isFinite(parsed) && parsed > 0) entry[key] = Math.round(parsed);
		}
		const meta = { ...tariff.meta, [id]: { ...(tariff.meta[id] ?? {}), ...entry } };
		for (const [key, value] of Object.entries(meta[id])) if (value === null) delete meta[id][key];
		if (Object.keys(meta[id]).length === 0) delete meta[id];
		const next = { ...tariff, meta };
		const run = saving.then(async () => {
			tariff = next;
			await writeTariff();
		});
		saving = run.catch(() => {});
		return run.then(() => ({ ...(tariff.meta[id] ?? {}) }));
	}

	/**
	 * Refresh every price source: ApiMira ledger, DeepSeek table, FX.
	 * @param {boolean} force - whether to overwrite even a user-typed rate.
	 * @returns {Promise<object>} what the refresh changed.
	 */
	async function refreshPrices(force) {
		const report = { usdRub: 0, updated: [], skipped: [], errors: [] };
		const onError = (message) => report.errors.push(message);

		// 1. The DeepSeek table, which carries peak and off-peak rows.
		try {
			const html = await fetchText(DEEPSEEK_PRICING, { timeoutMs: 25000 });
			const parsed = parseDeepSeekPricing(html);
			if (parsed === null) {
				report.errors.push('DeepSeek: не удалось разобрать таблицу, оставлена прежняя');
			} else {
				tariff.deepseek = parsed;
				tariff.deepseekAt = Date.now();
				report.updated.push({ model: 'deepseek:flash', source: 'прайс DeepSeek', usd: parsed.flash.miss });
				report.updated.push({ model: 'deepseek:pro', source: 'прайс DeepSeek', usd: parsed.pro.miss });
			}
		} catch (error) {
			report.errors.push(`DeepSeek: ${error instanceof Error ? error.message : String(error)}`);
		}

		// 2. The ApiMira ledger, which is the exact price charged per operation.
		const records = await apimiraUsage(onError);
		if (records.length > 0) {
			tariff.apimira = apimiraHistory(records);
			for (const model of Object.keys(tariff.apimira)) {
				const points = tariff.apimira[model];
				const last = points[points.length - 1];
				report.updated.push({ model: `apimira:${model}`, source: 'биллинг ApiMira', usd: last.miss });
			}
		}

		// 3. Today's FX, then a rate for every day that carries usage.
		try {
			const daily = await fetchJson(CBR_RATE, { timeoutMs: 20000 });
			const unit = (code) => {
				const entry = daily?.Valute?.[code];
				const nominal = Number.parseFloat(String(entry?.Nominal ?? '1'));
				const value = Number.parseFloat(String(entry?.Value ?? ''));
				if (!Number.isFinite(value) || !Number.isFinite(nominal) || nominal <= 0) return 0;
				const perUnit = value / nominal;
				return Number.isFinite(perUnit) && perUnit > 0 && perUnit < 10000 ? perUnit : 0;
			};
			const usd = unit('USD');
			const cny = unit('CNY');
			if (Number.isFinite(usd) && usd > 0 && usd < 1000) {
				tariff.usdRub = Math.round(usd * 10000) / 10000;
				tariff.usdRubAt = Date.parse(daily?.Date ?? '') || Date.now();
				tariff.fx[dayOf(Date.now())] = tariff.usdRub;
				report.usdRub = tariff.usdRub;
			} else {
				report.errors.push('ЦБ РФ: не удалось прочитать курс USD');
			}
			if (cny > 0 && cny < 1000) {
				tariff.cnyRub[dayOf(Date.now())] = Math.round(cny * 10000) / 10000;
				report.cnyRub = Math.round(cny * 10000) / 10000;
			} else {
				report.errors.push('ЦБ РФ: не удалось прочитать курс CNY');
			}
		} catch (error) {
			report.errors.push(`ЦБ РФ: ${error instanceof Error ? error.message : String(error)}`);
		}

		// 4. `models.dev` only fills models nothing else priced.
		let catalogue;
		try {
			catalogue = await fetchJson(MODELS_DEV, { timeoutMs: 30000 });
		} catch (error) {
			report.errors.push(`models.dev: ${error instanceof Error ? error.message : String(error)}`);
		}
		if (catalogue !== undefined) {
			tariff.catalogue = {};
			for (const [providerId, provider] of Object.entries(catalogue ?? {})) {
				for (const [id, entry] of Object.entries(provider?.models ?? {})) {
					const rates = modelsDevRates(entry);
					if (rates === null) continue;
					tariff.catalogue[`${providerId}/${id}`] = rates;
				}
			}
			report.updated.push({ model: 'models.dev', source: 'каталог models.dev', usd: 0 });
		}

		if (force) report.skipped.length = 0;
		refreshedAt = Date.now();
		// New prices mean every folded row has to be priced again.
		fold.stale = true;
		await saving.then(writeTariff).catch(() => {});
		return report;
	}

	/**
	 * Find the ApiMira price history that belongs to one Session model id.
	 *
	 * A Session records `apimira/deepseek/deepseek-v4.1-flash` while the billing
	 * ledger keys the same model `deepseek/deepseek-v4.1-flash`, so the provider
	 * prefix has to be stripped before the two can meet. Only an ApiMira model
	 * may consult this ledger: another provider's price for the same model is not
	 * the price this harness pays.
	 * @param {string} model - `provider/model` as the log spells it.
	 * @returns {Array<object> | undefined} the history, when one exists.
	 */
	function apimiraHistoryFor(model) {
		const slash = model.indexOf('/');
		if (slash === -1) return undefined;
		const bare = model.slice(slash + 1);
		const direct = tariff.apimira[bare] ?? tariff.apimira[model];
		if (Array.isArray(direct) && direct.length > 0) return direct;
		const key = modelKey(bare);
		for (const [id, list] of Object.entries(tariff.apimira)) {
			if (!Array.isArray(list) || list.length === 0) continue;
			if (modelKey(id) === key) return list;
		}
		return undefined;
	}

	/**
	 * The DeepSeek table row for one model, priced for the given instant.
	 * @param {string} model - `provider/model`.
	 * @param {number} ms - event timestamp, which selects the peak band.
	 * @returns {{ rates: object, source: string }} USD rates.
	 */
	function deepseekRatesFor(model, ms) {
		const table = tariff.deepseek ?? DEEPSEEK_FALLBACK;
		const family = /pro/u.test(modelKey(model)) ? table.pro : table.flash;
		const peak = isPeak(ms);
		const band = peak ? 'peak' : 'off';
		return {
			rates: {
				hit: family.hit[band],
				miss: family.miss[band],
				out: family.out[band],
			},
			source: peak ? 'deepseek-peak' : 'deepseek-offpeak',
		};
	}

	/**
	 * Resolve the USD, peak-aware rates for one model on one day.
	 *
	 * The search order is the trust order, per provider: a rate the user typed,
	 * then the provider's own record of what it charged, then the published
	 * table, then the public catalogue. The provider prefix decides which of
	 * those applies — a ledger for one provider must never price another.
	 * @param {string} model - `provider/model`.
	 * @param {number} ms - event timestamp, which selects both the tariff and the peak band.
	 * @returns {{ rates: { hit: number, miss: number, out: number }, source: string, rouble?: boolean } | null} USD rates, or null when unpriced.
	 */
	function usdRatesFor(model, ms) {
		// An account may carry its own price for a model: a reseller sells the same
		// model at its own rate, so its bill must not be priced with the market one.
		const accountRate = accountRatesFor(accounts.accounts[accountIdOf(model)], model);
		if (accountRate !== null) return accountRate;
		const manual = tariff.manual[model];
		if (manual !== undefined && (manual.hit > 0 || manual.miss > 0 || manual.out > 0)) {
			return { rates: { hit: manual.hit, miss: manual.miss, out: manual.out }, source: 'manual', rouble: true };
		}
		const slash = model.indexOf('/');
		const provider = slash === -1 ? '' : model.slice(0, slash);
		// The official DeepSeek account is billed from DeepSeek's own table.
		if (provider === 'deepseek-account' || provider === 'deepseek-official') {
			return deepseekRatesFor(model, ms);
		}
		if (provider === 'apimira') {
			const history = apimiraHistoryFor(model);
			if (history !== undefined && history.length > 0) {
				let chosen = history[0];
				for (const point of history) {
					if (point.at <= ms) chosen = point;
					else break;
				}
				return { rates: { hit: chosen.hit, miss: chosen.miss, out: chosen.out }, source: 'apimira' };
			}
		}
		const catalogue = tariff.catalogue[model] ?? tariff.catalogue[`apimira/${model}`];
		if (catalogue !== undefined) return { rates: catalogue, source: 'models.dev' };
		// A model with no other record still prices from the DeepSeek family table.
		if (/deepseek/u.test(modelKey(model))) return deepseekRatesFor(model, ms);
		return null;
	}

	/**
	 * Price one token set.
	 * @param {{ hit: number, miss: number, out: number }} tokens - billed tokens.
	 * @param {{ hit: number, miss: number, out: number }} rates - price per million.
	 * @returns {number} the amount in the rate's own currency.
	 */
	function priceTokens(tokens, rates) {
		return (tokens.hit / 1e6) * rates.hit
			+ (tokens.miss / 1e6) * rates.miss
			+ (tokens.out / 1e6) * rates.out;
	}

	/**
	 * The rouble-per-dollar rate that applies to one day.
	 *
	 * A pinned purchase rate wins over the Central Bank's quotation, because what
	 * the credit actually cost is not what the market said that day. The pin is
	 * dated, so a later purchase at a different price does not rewrite the bills
	 * that were already settled at the earlier one.
	 * @param {string} day - `YYYY-MM-DD`.
	 * @returns {{ rate: number, source: 'pinned'|'cbr' }} the rate and where it came from.
	 */
	function effectiveFx(day) {
		const pinnedDays = Object.keys(tariff.fxManual ?? {}).sort();
		let pinned = 0;
		for (const candidate of pinnedDays) if (candidate <= day) pinned = tariff.fxManual[candidate];
		if (pinned > 0) return { rate: pinned, source: 'pinned' };
		return { rate: tariff.fx[day] ?? tariff.usdRub ?? 0, source: 'cbr' };
	}

	/**
	 * How many yuan one dollar bought on one day.
	 *
	 * This is a market cross rate and deliberately ignores a pinned rouble rate:
	 * a purchase rate in roubles says nothing about how dollars trade for yuan.
	 * @param {string} day - `YYYY-MM-DD`.
	 * @returns {number} yuan per dollar, or 0 when unknown.
	 */
	function cnyPerUsdOf(day) {
		const cnyRub = tariff.cnyRub?.[day];
		const usdRub = tariff.fx[day] ?? tariff.usdRub;
		if (!(cnyRub > 0) || !(usdRub > 0)) return 0;
		return usdRub / cnyRub;
	}

	/**
	 * Convert one model-day bucket into roubles.
	 *
	 * Peak and off-peak halves are priced separately because they carry different
	 * rates, and the day's own FX rate is used because the rouble moved too.
	 * @param {string} model - `provider/model`.
	 * @param {object} bucket - a day bucket carrying `peak` and `off` token sets.
	 * @param {string} day - `YYYY-MM-DD`.
	 * @returns {{ cost: number, costUsd: number, costCny: number, priced: boolean }} amounts, and whether a rate existed.
	 */
	function costOfBucket(model, bucket, day) {
		// The day, not the instant, selects the tariff: a price change takes
		// effect for a whole calendar day. The peak band is already baked into
		// which half of the bucket a token landed in, so each half is priced with
		// the band its own instant earned.
		const midday = Date.parse(`${day}T12:00:00Z`);
		const resolved = usdRatesFor(model, midday);
		if (resolved === null) return { cost: 0, costUsd: 0, costCny: 0, priced: false };
		const isTable = resolved.source === 'deepseek-peak' || resolved.source === 'deepseek-offpeak';
		const peakCost = isTable
			? priceTokensWithBand(model, bucket.peak, true)
			: priceTokens(bucket.peak, resolved.rates);
		const offCost = isTable
			? priceTokensWithBand(model, bucket.off, false)
			: priceTokens(bucket.off, resolved.rates);
		const usd = peakCost + offCost;
		if (usd === 0) return { cost: 0, costUsd: 0, costCny: 0, priced: true };
		const cny = usd * cnyPerUsdOf(day);
		if (resolved.rouble === true) {
			// A rate the user typed is already in roubles; its dollar value is
			// that amount converted back at the same day's rate.
			const fx = effectiveFx(day).rate;
			return { cost: usd, costUsd: fx > 0 ? usd / fx : 0, costCny: cny, priced: true };
		}
		// The day's own rate, or the pinned purchase rate, decides the roubles.
		const fx = effectiveFx(day).rate;
		if (fx === 0) return { cost: 0, costUsd: 0, costCny: cny, priced: false };
		return { cost: usd * fx, costUsd: usd, costCny: cny, priced: true };
	}

	/**
	 * Price tokens against the DeepSeek table's named band.
	 * @param {string} model - `provider/model`.
	 * @param {{ hit: number, miss: number, out: number }} tokens - billed tokens.
	 * @param {boolean} peak - which band to apply.
	 * @returns {number} USD.
	 */
	function priceTokensWithBand(model, tokens, peak) {
		const table = tariff.deepseek ?? DEEPSEEK_FALLBACK;
		const family = /pro/u.test(modelKey(model)) ? table.pro : table.flash;
		const band = peak ? 'peak' : 'off';
		return priceTokens(tokens, {
			hit: family.hit[band],
			miss: family.miss[band],
			out: family.out[band],
		});
	}

	/**
	 * Price one request sample.
	 *
	 * A sample is one model request, so the tariff of its own day and its own
	 * peak band apply — the same rule the whole-row price already follows.
	 * @param {string} model - `provider/model`.
	 * @param {{ t: number, hit: number, miss: number, out: number, peak: boolean }} sample - the request.
	 * @returns {object} the priced request.
	 */
	function costOfSample(model, sample) {
		const half = sample.peak === true ? 'peak' : 'off';
		const bucket = { peak: emptyTokens(), off: emptyTokens() };
		bucket[half].hit = numberOrZero(sample.hit);
		bucket[half].miss = numberOrZero(sample.miss);
		bucket[half].out = numberOrZero(sample.out);
		const priced = costOfBucket(model, bucket, dayOf(sample.t));
		return {
			at: sample.t,
			model,
			hit: bucket[half].hit,
			miss: bucket[half].miss,
			out: bucket[half].out,
			peak: sample.peak === true,
			promptTokens: bucket[half].hit + bucket[half].miss,
			cost: priced.cost,
			costUsd: priced.costUsd,
			costCny: priced.costCny,
			priced: priced.priced,
		};
	}

	/**
	 * Price every request of one row, oldest first, and summarize them.
	 * @param {object} row - a priced row still carrying `samples`.
	 * @returns {{ requests: Array<object>, stats: object }} the timeline and its summary.
	 */
	function priceSamples(row) {
		const requests = [];
		for (const sample of row.samples ?? []) requests.push(costOfSample(sample.model, sample));
		requests.sort((left, right) => left.at - right.at);
		let totalUsd = 0;
		let total = 0;
		let totalCny = 0;
		let unpriced = 0;
		const values = [];
		for (const request of requests) {
			totalUsd += request.costUsd;
			total += request.cost;
			totalCny += request.costCny;
			values.push(request.costUsd);
			if (request.priced !== true) unpriced += request.hit + request.miss + request.out;
		}
		let max = null;
		let min = null;
		for (const request of requests) {
			if (max === null || request.costUsd > max.costUsd) max = request;
			// The cheapest request is the cheapest one that actually cost
			// something: a zero-token "Reply with only: ok" is not a price floor.
			if (request.costUsd > 0 && (min === null || request.costUsd < min.costUsd)) min = request;
		}
		const stats = {
			count: requests.length,
			totalUsd: round6(totalUsd),
			total: round6(total),
			totalCny: round6(totalCny),
			avgUsd: requests.length === 0 ? 0 : round6(totalUsd / requests.length),
			maxUsd: max === null ? 0 : max.costUsd,
			minUsd: min === null ? 0 : min.costUsd,
			medianUsd: round6(median(values)),
			max: max === null ? null : { at: max.at, model: max.model, costUsd: max.costUsd, sessionId: row.id, title: row.title },
			min: min === null ? null : { at: min.at, model: min.model, costUsd: min.costUsd, sessionId: row.id, title: row.title },
			unpriced,
		};
		return { requests, stats };
	}

	/**
	 * The summary alone, for a row shipped without its samples.
	 * @param {object} row - a priced row still carrying `samples`.
	 * @returns {object} count, totals, average, extremes.
	 */
	function summarizeSamples(row) {
		return priceSamples(row).stats;
	}

	/**
	 * Price a whole row, per day and in total.
	 * @param {object} row - a panel row carrying `byModel[].days`.
	 * @returns {{ cost: number, costToday: number, unpriced: number, sources: Set<string> }} roubles.
	 */
	function priceRow(row) {
		const todayKey = dayOf(Date.now());
		let cost = 0;
		let costUsd = 0;
		let costCny = 0;
		let costToday = 0;
		let costTodayUsd = 0;
		let costTodayCny = 0;
		let unpriced = 0;
		// What the same usage cost the wallet once the account's deal is applied.
		let realCost = 0;
		let realCostUsd = 0;
		let realCostCny = 0;
		const multipliers = new Set();
		const sources = new Set();
		/** Each model's share, in every currency, so a chip can state any of them. */
		const byModelCost = {};
		const byModelCostUsd = {};
		const byModelCostCny = {};
		for (const bucket of row.byModel ?? []) {
			let bucketCost = 0;
			let bucketUsd = 0;
			let bucketCny = 0;
			let bucketPriced = 0;
			for (const day of bucket.days ?? []) {
				const result = costOfBucket(bucket.model, day, day.day);
				if (!result.priced) {
					unpriced += (day.peak.hit + day.off.hit + day.peak.miss + day.off.miss + day.peak.out + day.off.out);
					continue;
				}
				bucketCost += result.cost;
				bucketUsd += result.costUsd;
				bucketCny += result.costCny;
				bucketPriced += 1;
				cost += result.cost;
				costUsd += result.costUsd;
				costCny += result.costCny;
				if (day.day === todayKey) {
					costToday += result.cost;
					costTodayUsd += result.costUsd;
					costTodayCny += result.costCny;
				}
				const rates = usdRatesFor(bucket.model, Date.parse(`${day.day}T12:00:00Z`));
				if (rates !== null) sources.add(rates.source);
			}
			if (bucketPriced > 0) {
				byModelCost[bucket.model] = round6(bucketCost);
				byModelCostUsd[bucket.model] = round6(bucketUsd);
				byModelCostCny[bucket.model] = round6(bucketCny);
				const deal = dealFor(accounts.accounts[accountIdOf(bucket.model)], bucket.model);
				const factor = deal.free ? 0 : deal.multiplier > 1 ? 1 / deal.multiplier : 1;
				multipliers.add(deal.free ? 0 : deal.multiplier);
				realCost += bucketCost * factor;
				realCostUsd += bucketUsd * factor;
				realCostCny += bucketCny * factor;
			}
		}
		return {
			cost: round6(cost),
			costUsd: round6(costUsd),
			costCny: round6(costCny),
			realCost: round6(realCost),
			realCostUsd: round6(realCostUsd),
			realCostCny: round6(realCostCny),
			savedUsd: round6(Math.max(0, costUsd - realCostUsd)),
			dealMultiplier: multipliers.size === 1 ? [...multipliers][0] : 0,
			costToday: round6(costToday),
			costTodayUsd: round6(costTodayUsd),
			costTodayCny: round6(costTodayCny),
			unpriced,
			sources,
			byModelCost,
			byModelCostUsd,
			byModelCostCny,
		};
	}

	/**
	 * An empty bucket for summing a Session tree.
	 * @returns {object} counters at zero, in every currency.
	 */
	function blankSum() {
		return {
			cost: 0, costUsd: 0, costCny: 0,
			inputTokens: 0, outputTokens: 0, modelRequests: 0, toolCalls: 0,
		};
	}

	/**
	 * Add one folded Session to a sum.
	 * @param {object} target - bucket to grow.
	 * @param {object} row - folded row, carrying tokens and tool calls.
	 * @param {object} [price] - its bill, when the row is not decorated yet.
	 * @returns {void}
	 */
	function addToSum(target, row, price) {
		const bill = price ?? row;
		target.cost += numberOrZero(bill.cost);
		target.costUsd += numberOrZero(bill.costUsd);
		target.costCny += numberOrZero(bill.costCny);
		target.inputTokens += numberOrZero(row.inputTokens);
		target.outputTokens += numberOrZero(row.outputTokens);
		target.modelRequests += numberOrZero(row.modelRequests);
		target.toolCalls += numberOrZero(row.toolCalls);
	}

	/**
	 * Round a sum for the wire, with the aliases the receipt reads.
	 * @param {object} block - a bucket from {@link blankSum}.
	 * @returns {object} the rounded bucket.
	 */
	function roundSum(block) {
		return {
			...block,
			cost: round6(block.cost),
			costUsd: round6(block.costUsd),
			costCny: round6(block.costCny),
			requests: block.modelRequests,
			tools: block.toolCalls,
		};
	}

	/**
	 * Read the model a listed Session last used, from its projection.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} live - the attached Session, when it is live.
	 * @param {any} header - the listed header.
	 * @returns {string | null} `provider/model`, or null.
	 */
	function projectedModel(ctxOf, live, header) {
		let selection;
		const projections = ctxOf.get('sessionProjections');
		if (live !== undefined && projections !== undefined) {
			try {
				selection = projections.snapshot(live, ['modelSelection'])?.values?.modelSelection;
			} catch {
				selection = undefined;
			}
		}
		if (selection === undefined) {
			const cacheOf = ctxOf.get('sessionProjectionCache');
			if (cacheOf !== undefined) {
				try {
					selection = cacheOf.cachedSnapshot(header, ['modelSelection'])?.values?.modelSelection;
				} catch {
					selection = undefined;
				}
			}
		}
		const lastUsed = selection?.lastUsed ?? selection ?? undefined;
		const provider = typeof lastUsed?.provider === 'string' ? lastUsed.provider : '';
		const model = typeof lastUsed?.model === 'string' ? lastUsed.model : '';
		if (model.length === 0) return null;
		return provider.length === 0 ? model : `${provider}/${model}`;
	}

	/**
	 * Fold one Session, reusing the cached result while its log is unchanged.
	 *
	 * A Session that is not attached cannot gain events, so its row is final: it
	 * is served from the cache without touching the log again. Only a live
	 * Session re-reads, which is also the only case where the answer can move.
	 * @param {any} ctxOf - the injected context, for optional projection reads.
	 * @param {any} query - the injected Session query service.
	 * @param {any} record - listed Session.
	 * @param {boolean} isLive - whether the Session is attached right now.
	 * @returns {Promise<object>} one panel row.
	 */
	async function rowFor(ctxOf, query, record, isLive) {
		const header = record.header;
		const id = header.id;
		const stamp = seqOf(ctxOf, isLive ? ctxOf.get('sessions')?.get?.(id) : undefined, header);
		const cached = cache.get(id);
		// The stamp matching means the log holds nothing the cached fold lacks,
		// so re-reading it could only reproduce the same numbers.
		if (cached !== undefined && stamp !== null && cached.seq === stamp) return cached.row;
		if (cached !== undefined && !isLive && stamp === null) return cached.row;
		let events = [];
		let allEvents = [];
		let inherited = 0;
		let ver = -1;
		try {
			const snapshot = await query.readSession(id);
			allEvents = snapshot?.events ?? [];
			inherited = Math.max(0, snapshot?.inheritedEventCount ?? 0);
			// A Session started from an existing one copies its parent's journal
			// prefix. Those requests were paid for by the parent, so only what came
			// after the prefix is this Session's own spend.
			events = inherited > 0 ? allEvents.slice(inherited) : allEvents;
			ver = inherited + allEvents.length;
		} catch {
			// A Session whose log cannot be read still lists, with no usage.
			return {
				id,
				createdAt: header.createdAt,
				lastActivity: header.createdAt,
				title: null,
				folder: typeof header.cwd === 'string' && header.cwd !== '' ? header.cwd : null,
				model: null,
				subagent: header.origin === 'subagent',
				parentSession: header.parentSession ?? null,
				depth: header.delegationDepth ?? 0,
				unreadable: true,
				userMessages: 0,
				turns: 0,
				cacheHitTokens: 0, cacheMissTokens: 0, inputTokens: 0, outputTokens: 0,
				modelRequests: 0, toolCalls: 0,
				byModel: [], days: [], samples: [],
			};
		}
		if (cached !== undefined && stamp === null && cached.seq === ver) return cached.row;
		const folded = foldUsage(events);
		const model = projectedModel(ctxOf, isLive ? ctxOf.get('sessions')?.get?.(id) : undefined, header)
			?? selectedModel(events)
			?? selectedModel(allEvents);
		const row = {
			id,
			createdAt: header.createdAt,
			lastActivity: folded.total.lastActivity || header.createdAt,
			// A fork inherits its parent's title while it has no prompt of its own.
			title: sessionTitle(events) ?? sessionTitle(allEvents),
			// The Session's working directory: the folder a person files it under.
			folder: typeof header.cwd === 'string' && header.cwd !== '' ? header.cwd : null,
			model,
			subagent: header.origin === 'subagent',
			parentSession: header.parentSession ?? null,
			depth: header.delegationDepth ?? 0,
			inheritedEvents: inherited,
			...folded.total,
			// Usage logged before the first selection belongs to this model.
			byModel: attributeUnknown(folded.byModel, model),
			samples: folded.samples,
			days: folded.days,
		};
		// Without a projection stamp the event count is the only stamp available.
		cache.set(id, { seq: stamp ?? ver, row });
		if (stamp !== null) void flushSessionCache();
		return row;
	}

	/**
	 * Add one day's counters into a merged day list.
	 *
	 * The peak and off-peak halves stay apart, because the merged row is still
	 * read by the same day totals that price each half differently.
	 * @param {Array<object>} list - accumulator, one entry per `YYYY-MM-DD`.
	 * @param {object} source - one day's counters.
	 * @returns {void}
	 */
	function addDay(list, source) {
		if (source === null || source === undefined) return;
		const day = typeof source.day === 'string' ? source.day : '';
		if (day === '') return;
		let found = list.find((entry) => entry.day === day);
		if (found === undefined) {
			found = { day, peak: emptyTokens(), off: emptyTokens(), modelRequests: 0, toolCalls: 0 };
			list.push(found);
		}
		addTokens(found.peak, source.peak ?? emptyTokens());
		addTokens(found.off, source.off ?? emptyTokens());
		found.modelRequests += numberOrZero(source.modelRequests);
		found.toolCalls += numberOrZero(source.toolCalls);
	}

	/**
	 * Fold several Sessions into one chat row.
	 *
	 * A tool that opens one Session per request leaves a run of small rows that
	 * share a machine title. As a chat they are one conversation with one bill,
	 * while every member keeps its own row, so the chat can still be expanded
	 * down to the individual requests.
	 * @param {{ key: string, title: string }} group - the chat definition.
	 * @param {Array<object>} members - priced top-level rows that belong to it.
	 * @returns {object} the chat row, shaped like any other row.
	 */
	function mergeChat(group, members) {
		const id = `chat:${group.key}`;
		const meta = tariff.meta[id] ?? {};
		const created = members.map((row) => numberOrZero(row.createdAt)).filter((value) => value > 0);
		const activity = members.map((row) => numberOrZero(row.lastActivity)).filter((value) => value > 0);
		const merged = {
			id,
			title: group.title,
			chat: true,
			grouped: false,
			subagent: false,
			parentSession: null,
			depth: 0,
			folder: null,
			createdAt: created.length === 0 ? Date.now() : Math.min(...created),
			lastActivity: activity.length === 0 ? (created.length === 0 ? Date.now() : Math.max(...created)) : Math.max(...activity),
			model: null,
			cacheHitTokens: 0,
			cacheMissTokens: 0,
			inputTokens: 0,
			outputTokens: 0,
			modelRequests: 0,
			toolCalls: 0,
			userMessages: 0,
			turns: 0,
			byModel: [],
			days: [],
			samples: [],
			empty: false,
			cost: 0,
			costUsd: 0,
			costCny: 0,
			costToday: 0,
			costTodayUsd: 0,
			costTodayCny: 0,
			unpricedTokens: 0,
			priceSource: '',
			live: false,
			children: [],
		};
		const buckets = new Map();
		const sources = new Set();
		const folders = new Set();
		for (const row of members) {
			merged.cacheHitTokens += numberOrZero(row.cacheHitTokens);
			merged.cacheMissTokens += numberOrZero(row.cacheMissTokens);
			merged.inputTokens += numberOrZero(row.inputTokens);
			merged.outputTokens += numberOrZero(row.outputTokens);
			merged.modelRequests += numberOrZero(row.modelRequests);
			merged.toolCalls += numberOrZero(row.toolCalls);
			merged.userMessages += numberOrZero(row.userMessages);
			merged.turns += numberOrZero(row.turns);
			merged.cost += numberOrZero(row.cost);
			merged.costUsd += numberOrZero(row.costUsd);
			merged.costCny += numberOrZero(row.costCny);
			merged.costToday += numberOrZero(row.costToday);
			merged.costTodayUsd += numberOrZero(row.costTodayUsd);
			merged.costTodayCny += numberOrZero(row.costTodayCny);
			merged.unpricedTokens += numberOrZero(row.unpricedTokens);
			if (row.live === true) merged.live = true;
			if (typeof row.folder === 'string' && row.folder !== '') folders.add(row.folder);
			for (const part of String(row.priceSource ?? '').split(',')) if (part !== '') sources.add(part);
			merged.children.push(row.id);
			for (const sample of row.samples ?? []) merged.samples.push(sample);
			for (const day of row.days ?? []) addDay(merged.days, day);
			for (const bucket of row.byModel ?? []) {
				let target = buckets.get(bucket.model);
				if (target === undefined) {
					target = {
						model: bucket.model,
						cacheHitTokens: 0, cacheMissTokens: 0, inputTokens: 0, outputTokens: 0,
						modelRequests: 0, toolCalls: 0,
						peak: emptyTokens(), off: emptyTokens(), days: [],
						cost: 0, costUsd: 0, costCny: 0,
					};
					buckets.set(bucket.model, target);
				}
				target.cacheHitTokens += numberOrZero(bucket.cacheHitTokens);
				target.cacheMissTokens += numberOrZero(bucket.cacheMissTokens);
				target.inputTokens += numberOrZero(bucket.inputTokens);
				target.outputTokens += numberOrZero(bucket.outputTokens);
				target.modelRequests += numberOrZero(bucket.modelRequests);
				target.toolCalls += numberOrZero(bucket.toolCalls);
				target.cost += numberOrZero(bucket.cost);
				target.costUsd += numberOrZero(bucket.costUsd);
				target.costCny += numberOrZero(bucket.costCny);
				addTokens(target.peak, bucket.peak ?? emptyTokens());
				addTokens(target.off, bucket.off ?? emptyTokens());
				for (const day of bucket.days ?? []) addDay(target.days, day);
			}
		}
		merged.days.sort((left, right) => left.day.localeCompare(right.day));
		merged.byModel = [...buckets.values()].sort((left, right) => right.inputTokens - left.inputTokens);
		// The chat is named by the model that carried most of its tokens, which is
		// what the model column shows for any other row.
		merged.model = merged.byModel.length === 0 ? null : merged.byModel[0].model;
		merged.priceSource = [...sources].join(',');
		if (meta.createdAt !== undefined) merged.createdAt = meta.createdAt;
		// A chat belongs to a folder only when all of its members share one.
		merged.folder = folders.size === 1 ? [...folders][0] : null;
		if (meta.lastActivity !== undefined) merged.lastActivity = meta.lastActivity;
		merged.createdAtEdited = meta.createdAt !== undefined;
		merged.lastActivityEdited = meta.lastActivity !== undefined;
		return merged;
	}

	/**
	 * Fold every Session and price it: the one read all three panels share.
	 *
	 * The returned rows still carry their request samples, so the statistics and
	 * history endpoints can build a timeline without touching a Session log again.
	 * The usage payload strips them before the browser sees them.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @returns {Promise<object>} priced rows, the tree, and the timings.
	 */
	async function collectUsage(ctxOf, query, sessions) {
		const startedAt = performance.now();
		const listed = await query.listSessions();
		const listedAt = performance.now();
		const live = new Set((sessions?.list() ?? []).map((session) => session.id));
		const rows = [];
		for (let index = 0; index < listed.length; index += FOLD_BATCH) {
			const batch = listed.slice(index, index + FOLD_BATCH);
			rows.push(...await Promise.all(batch.map((record) =>
				rowFor(ctxOf, query, record, live.has(record.header.id)))));
		}
		const foldedAt = performance.now();
		const known = new Set(listed.map((record) => record.header.id));
		for (const record of listed) knownHeaders.set(record.header.id, record);
		for (const id of [...cache.keys()]) if (!known.has(id)) cache.delete(id);
		for (const id of [...knownHeaders.keys()]) if (!known.has(id)) knownHeaders.delete(id);

		/** Every model that actually appears in a log needs a rate row. */
		const models = new Set();
		for (const row of rows) for (const bucket of row.byModel ?? []) models.add(bucket.model);

		// What each model costs right now, so the rate table can state the
		// automatic price instead of leaving it implied by an empty override.
		const now = Date.now();
		const effective = {};
		for (const model of models) {
			const resolved = usdRatesFor(model, now);
			if (resolved === null) continue;
			effective[model] = {
				source: resolved.source,
				rouble: resolved.rouble === true,
				rates: resolved.rates,
			};
		}

		// Make sure every day that carries usage has an FX rate before pricing.
		const days = new Set();
		for (const row of rows) for (const bucket of row.byModel ?? []) {
			for (const day of bucket.days ?? []) days.add(day.day);
		}
		const fxErrors = [];
		await fillFx(days, (message) => fxErrors.push(message));

		const priced = rows.map((row) => decorate(row, priceRow(row), live.has(row.id)));
		for (const row of priced) row.children = [];

		// A tool that opens one Session per request reads as one chat. Folding its
		// rows together keeps the table about conversations instead of traffic.
		for (const group of CHAT_GROUPS) {
			const members = priced.filter((row) => row.parentSession === null && group.match(row.id, row.title ?? ''));
			// One row is a Session, not a chat: folding it would only hide its name.
			if (members.length < 2) continue;
			const chat = mergeChat(group, members);
			for (const row of members) {
				row.grouped = true;
				row.chatKey = group.key;
			}
			priced.push(chat);
		}

		/** Nest each sub-agent under the Session that spawned it. */
		const byId = new Map(priced.map((row) => [row.id, row]));
		const topLevel = [];
		for (const row of priced) {
			// A chat member hangs under its chat, so it is not a top-level Session.
			if (row.grouped === true) continue;
			const parent = row.parentSession === null ? undefined : byId.get(row.parentSession);
			if (parent === undefined) topLevel.push(row);
			else parent.children.push(row.id);
		}

		const finishedAt = performance.now();
		/** Context windows are asked of the adapter once per model, never per row. */
		const windows = new Map();
		const windowOf = async (model) => {
			if (model === null || model === '') return 0;
			if (windows.has(model)) return windows.get(model);
			let size = 0;
			const llm = ctxOf.get('llm');
			if (llm !== undefined && typeof llm.resolveModelInfo === 'function') {
				const slash = model.indexOf('/');
				const provider = slash < 0 ? model : model.slice(0, slash);
				const id = slash < 0 ? model : model.slice(slash + 1);
				try {
					const info = await llm.resolveModelInfo(provider, id);
					size = numberOrZero(info?.context?.contextWindow);
				} catch {
					size = 0;
				}
			}
			windows.set(model, size);
			return size;
		};
		for (const row of priced) {
			const samples = row.samples ?? [];
			row.contextWindow = await windowOf(row.model);
			const last = samples.length === 0 ? undefined : samples[samples.length - 1];
			row.promptTokens = last === undefined ? 0 : numberOrZero(last.hit) + numberOrZero(last.miss);
		}
		return {
			rows: priced,
			topLevel: topLevel.map((row) => row.id),
			models,
			effective,
			fxErrors,
			timings: {
				list: Math.round(listedAt - startedAt),
				fold: Math.round(foldedAt - listedAt),
				price: Math.round(performance.now() - foldedAt),
				total: Math.round(performance.now() - startedAt),
			},
		};
	}

	/**
	 * Collect usage once and share it.
	 *
	 * The panel opens with a usage request and the statistics view adds a second
	 * one; both fold every Session log, which is the expensive part. Sharing one
	 * in-flight fold (and holding it for a few seconds) turns that into one pass,
	 * while any new Session event marks it stale so nothing is shown long after
	 * it changed.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @returns {Promise<object>} the fold result.
	 */
	async function collectShared(ctxOf, query, sessions) {
		const ttl = 5000;
		if (fold.value !== null && fold.stale !== true && Date.now() - fold.at < ttl) return fold.value;
		if (fold.flight !== null) return fold.flight;
		fold.flight = collectUsage(ctxOf, query, sessions)
			.then((value) => {
				fold.value = value;
				fold.at = Date.now();
				fold.stale = false;
				return value;
			})
			.finally(() => { fold.flight = null; });
		return fold.flight;
	}

	/**
	 * Build the usage payload the panel and the composer receipt read.
	 *
	 * Requests are stripped from the answer on purpose: a few thousand samples per
	 * poll would dominate the response, while the panel only needs their summary.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @returns {Promise<object>} rows, tariff, and refresh state.
	 */
	async function usagePayload(ctxOf, query, sessions) {
		const collected = await collectShared(ctxOf, query, sessions);
		const rows = collected.rows.map((row) => {
			const { samples, requestStats, ...rest } = row;
			return { ...rest, requestStats: requestStats ?? summarizeSamples(row) };
		});
		return {
			rows,
			topLevel: collected.topLevel,
			tariff: {
				manual: tariff.manual,
				usdRub: tariff.usdRub,
				usdRubAt: tariff.usdRubAt,
				deepseekAt: tariff.deepseekAt,
				apimiraModels: Object.keys(tariff.apimira).length,
				fx: tariff.fx,
				cnyRub: tariff.cnyRub,
				fxManual: tariff.fxManual,
				fxToday: effectiveFx(dayOf(Date.now())),
				refreshedAt,
			},
			models: [...collected.models].sort(),
			effective: collected.effective,
			fxErrors: collected.fxErrors,
			timings: collected.timings,
			servedAt: Date.now(),
			timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		};
	}

	/**
	 * Attach the bill, the date overrides, and the model shares to a folded row.
	 * @param {object} row - the folded row.
	 * @param {object} price - the result of {@link priceRow}.
	 * @param {boolean} isLive - whether the Session is attached.
	 * @returns {object} the row the panel renders.
	 */
	/**
	 * Group one Session's model bill by the operator that owns each model id.
	 *
	 * The operator is the first segment of a model id, which is how the accounts
	 * document keys its wallets — so a row can say who was actually billed.
	 * @param {object} row - the folded row.
	 * @param {object} price - its price.
	 * @returns {Array<object>} operators, costliest first.
	 */
	function accountsOf(row, price) {
		const grouped = new Map();
		for (const bucket of row.byModel ?? []) {
			const id = accountIdOf(bucket.model);
			const usd = price.byModelCostUsd[bucket.model] ?? 0;
			const current = grouped.get(id) ?? { id, usd: 0, models: 0 };
			current.usd += usd;
			current.models += 1;
			grouped.set(id, current);
		}
		const totalUsd = price.costUsd ?? 0;
		return [...grouped.values()]
			.sort((left, right) => right.usd - left.usd)
			.map((entry) => {
				const share = totalUsd > 0 ? entry.usd / totalUsd : 0;
				const account = accounts.accounts[entry.id];
				const deal = dealFor(account);
				const factor = deal.free ? 0 : deal.multiplier > 1 ? 1 / deal.multiplier : 1;
				return {
					id: entry.id,
					title: account?.title ?? entry.id,
					configured: account !== undefined,
					models: entry.models,
					share,
					costUsd: entry.usd,
					cost: (price.cost ?? 0) * share,
					costCny: (price.costCny ?? 0) * share,
					deal: deal.multiplier,
					free: deal.free,
					costRealUsd: (price.realCostUsd ?? price.costUsd ?? 0) * share,
				};
			});
	}

	function decorate(row, price, isLive) {
		const meta = tariff.meta[row.id] ?? {};
		// A Session with no prompt never spent anything: opening "New session"
		// creates the record, and an unused one is noise in a cost report.
		const empty = (row.userMessages ?? 0) === 0
			&& (row.inputTokens ?? 0) === 0 && (row.outputTokens ?? 0) === 0
			&& (row.modelRequests ?? 0) === 0 && (row.toolCalls ?? 0) === 0;
		return {
			...row,
			empty,
			createdAt: meta.createdAt ?? row.createdAt,
			lastActivity: meta.lastActivity ?? row.lastActivity,
			createdAtEdited: meta.createdAt !== undefined,
			lastActivityEdited: meta.lastActivity !== undefined,
			cost: price.cost,
			costUsd: price.costUsd,
			costCny: price.costCny,
			costToday: price.costToday,
			costTodayUsd: price.costTodayUsd,
			costTodayCny: price.costTodayCny,
			// List price is what the tokens would cost at API rates; the wallet
			// paid the account's deal on them. Both are shipped so the panel can
			// say "paid so much, could have paid so much".
			costReal: price.realCost ?? price.cost,
			costRealUsd: price.realCostUsd ?? price.costUsd,
			costRealCny: price.realCostCny ?? price.costCny,
			savedUsd: price.savedUsd ?? 0,
			dealMultiplier: price.dealMultiplier ?? 0,
			unpricedTokens: price.unpriced,
			priceSource: [...price.sources].join(','),
			// Each model's share of the bill, in every currency, so its chip can
			// state it in whichever one the panel is showing. `costReal` is what
			// left the wallet when a subscription covers the list price.
			byModel: (row.byModel ?? []).map((bucket) => {
				const deal = dealFor(accounts.accounts[accountIdOf(bucket.model)], bucket.model);
				const factor = deal.free ? 0 : deal.multiplier > 1 ? 1 / deal.multiplier : 1;
				const cost = price.byModelCost[bucket.model] ?? 0;
				const costUsd = price.byModelCostUsd[bucket.model] ?? 0;
				const costCny = price.byModelCostCny[bucket.model] ?? 0;
				return {
					...bucket,
					cost,
					costUsd,
					costCny,
					costReal: round6(cost * factor),
					costRealUsd: round6(costUsd * factor),
					costRealCny: round6(costCny * factor),
					dealMultiplier: deal.free ? 0 : deal.multiplier,
				};
			}),
			// Who paid: the operators behind this Session's models.
			accounts: accountsOf(row, price),
			live: isLive,
		};
	}

	/**
	 * Price one Session alone, for the composer's usage receipt.
	 *
	 * It reuses the same fold cache as the panel, so the answer arrives from the
	 * projection stamp unless this Session logged something since the last ask.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected session query service.
	 * @param {any} sessions - the injected live Session registry.
	 * @param {string} id - Session id.
	 * @returns {Promise<object>} the priced row, or an empty one.
	 */
	async function sessionPayload(ctxOf, query, sessions, id) {
		const live = new Set((sessions?.list() ?? []).map((session) => session.id));
		const listed = await listHeaders(query, id);
		const record = listed.find((item) => item.header.id === id) ?? knownHeaders.get(id);
		if (record?.header === undefined) return { found: false };
		const row = await rowFor(ctxOf, query, record, live.has(id));
		const price = priceRow(row);
		return {
			found: true,
			row: decorate(row, price, live.has(id)),
			rollup: await sessionRollup(ctxOf, query, sessions, listed, id, row, price),
		};
	}

	/**
	 * List Session headers, reusing the last answer for a few seconds.
	 *
	 * The composer receipt needs the parent links to find a chat's sub-agents,
	 * so it has to see the whole listing. Reusing it keeps the receipt cheap on
	 * a profile whose Sessions change by the second, while an unknown id still
	 * forces one fresh read so a brand-new chat is priced at once.
	 * @param {any} query - the injected session query service.
	 * @param {string} id - Session the caller asks about.
	 * @returns {Promise<ReadonlyArray<any>>} the listed Session records.
	 */
	async function listHeaders(query, id) {
		const fresh = Date.now() - headerList.at < 5000;
		if (fresh && headerList.records.some((record) => record.header.id === id)) return headerList.records;
		const listed = await query.listSessions();
		headerList.at = Date.now();
		headerList.records = listed;
		for (const record of listed) knownHeaders.set(record.header.id, record);
		return listed;
	}

	/**
	 * Sum a Session with the sub-agents it spawned, for the composer receipt.
	 *
	 * A Session states its own bill everywhere else; the composer is different,
	 * because the chat on screen spent the money of the whole tree it delegates
	 * to. A chat that runs as one Session per request counts as one chat here
	 * too, so the receipt matches the row the panel shows for it.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @param {ReadonlyArray<any>} listed - listed Session records.
	 * @param {string} id - the Session the composer is attached to.
	 * @param {object} row - its folded row.
	 * @param {object} price - its bill.
	 * @returns {Promise<object>} the chat, the sub-agents, and their total.
	 */
	async function sessionRollup(ctxOf, query, sessions, listed, id, row, price) {
		const live = new Set((sessions?.list() ?? []).map((session) => session.id));
		const records = new Map(listed.map((record) => [record.header.id, record]));
		/** Parent Session id to the Sessions it spawned, in listing order. */
		const kids = new Map();
		for (const record of listed) {
			const parent = record.header.parentSession ?? null;
			if (parent === null) continue;
			const bucket = kids.get(parent);
			if (bucket === undefined) kids.set(parent, [record.header.id]);
			else bucket.push(record.header.id);
		}
		const roots = new Set([id]);
		if ((records.get(id)?.header.parentSession ?? null) === null) {
			for (const group of CHAT_GROUPS) {
				if (!group.match(id, row.title ?? '') && !group.match(id, '')) continue;
				for (const record of listed) {
					if ((record.header.parentSession ?? null) !== null) continue;
					if (group.match(record.header.id, '')) roots.add(record.header.id);
				}
			}
		}
		/** Breadth-first over the parent links: the tree can nest several levels. */
		const queue = [...roots];
		const seen = new Set();
		const deeper = [];
		while (queue.length > 0) {
			const current = queue.shift();
			if (seen.has(current)) continue;
			seen.add(current);
			if (current !== id && !roots.has(current)) deeper.push(current);
			for (const child of kids.get(current) ?? []) queue.push(child);
		}
		/** The rest of a merged chat is a root too, so it is folded as one. */
		const others = [...deeper, ...[...roots].filter((rootId) => rootId !== id)];
		const folded = new Map([[id, { row, price }]]);
		for (let index = 0; index < others.length; index += FOLD_BATCH) {
			const batch = others.slice(index, index + FOLD_BATCH);
			const items = await Promise.all(batch.map(async (otherId) => {
				const record = records.get(otherId);
				if (record === undefined) return null;
				const otherRow = await rowFor(ctxOf, query, record, live.has(otherId));
				return { id: otherId, row: otherRow, price: priceRow(otherRow) };
			}));
			for (const item of items) if (item !== null) folded.set(item.id, item);
		}
		const chat = blankSum();
		const agents = blankSum();
		const total = blankSum();
		/** Model name to its share of the whole tree, for the receipt's tooltip. */
		const byModel = new Map();
		for (const [sessionId, entry] of folded) {
			const mine = roots.has(sessionId) ? chat : agents;
			addToSum(mine, entry.row, entry.price);
			addToSum(total, entry.row, entry.price);
			for (const bucket of entry.row.byModel ?? []) {
				const model = bucket.model ?? 'unknown';
				const found = byModel.get(model) ?? { model, cost: 0, costUsd: 0, costCny: 0 };
				found.cost += numberOrZero(entry.price.byModelCost?.[model]);
				found.costUsd += numberOrZero(entry.price.byModelCostUsd?.[model]);
				found.costCny += numberOrZero(entry.price.byModelCostCny?.[model]);
				byModel.set(model, found);
			}
		}
		const rounded = roundSum;
		return {
			sessions: folded.size,
			subagents: deeper.length,
			chatSessions: roots.size,
			chat: rounded(chat),
			agents: rounded(agents),
			total: rounded(total),
			byModel: [...byModel.values()]
				.filter((entry) => entry.cost > 0 || entry.costUsd > 0 || entry.costCny > 0)
				.sort((left, right) => right.costUsd - left.costUsd),
		};
	}

	/**
	 * A full-year heat grid, one cell per day including days with no usage.
	 *
	 * Empty days must exist: a grid that skips them would compress a quiet month
	 * into one column and misstate the rhythm.
	 * @param {Map<string, object>} dayMap - per-day totals keyed `YYYY-MM-DD`.
	 * @param {number} days - how many days back to cover.
	 * @returns {Array<object>} one entry per day, oldest first.
	 */
	function heatOf(dayMap, days) {
		const end = new Date();
		end.setHours(0, 0, 0, 0);
		const cells = [];
		for (let offset = days - 1; offset >= 0; offset -= 1) {
			const at = end.getTime() - offset * 86400000;
			const key = dayOf(at);
			const entry = dayMap.get(key);
			cells.push({
				day: key,
				requests: entry?.requests ?? 0,
				costUsd: entry?.costUsd ?? 0,
				cost: entry?.cost ?? 0,
				costCny: entry?.costCny ?? 0,
			});
		}
		return cells;
	}

	/**
	 * Bucket the whole history by day, ISO week, and month.
	 *
	 * The chart needs all three at once so switching the granularity costs no
	 * request, and every bucket carries its own start instant for the axis.
	 * @param {ReadonlyArray<{ at: number, costUsd: number, cost: number, costCny: number }>} requests - requests, oldest first.
	 * @returns {{ day: Array<object>, week: Array<object>, month: Array<object> }} the three bucketed timelines.
	 */
	function groupTimelines(requests) {
		const dayStart = (ms) => {
			const date = new Date(ms);
			date.setHours(0, 0, 0, 0);
			return date.getTime();
		};
		const weekStart = (ms) => {
			const date = new Date(dayStart(ms));
			return date.getTime() - ((date.getDay() + 6) % 7) * 86400000;
		};
		const monthStart = (ms) => {
			const date = new Date(ms);
			return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
		};
		const bucketBy = (keyOf) => {
			const map = new Map();
			for (const request of requests) {
				const at = keyOf(request.at);
				const entry = map.get(at) ?? { at, requests: 0, costUsd: 0, cost: 0, costCny: 0, maxUsd: 0 };
				entry.requests += 1;
				entry.costUsd += request.costUsd;
				entry.cost += request.cost;
				entry.costCny += request.costCny;
				if (request.costUsd > entry.maxUsd) entry.maxUsd = request.costUsd;
				map.set(at, entry);
			}
			return [...map.values()]
				.map((entry) => ({ ...entry, avgUsd: entry.requests === 0 ? 0 : entry.costUsd / entry.requests }))
				.sort((left, right) => left.at - right.at);
		};
		return { day: bucketBy(dayStart), week: bucketBy(weekStart), month: bucketBy(monthStart) };
	}

	/**
	 * Cache-hygiene findings over the recent timeline.
	 *
	 * Two different things wear the same symptom (`cacheReadTokens = 0`): a prefix
	 * that changed between requests, and a prefix cache that expired during a
	 * long pause. The first is a bug to fix, the second is normal — so they are
	 * reported separately, and small requests are ignored because a tiny prompt
	 * never populates the cache anyway.
	 * @param {ReadonlyArray<object>} rows - priced rows carrying samples.
	 * @param {number} nowMs - current instant.
	 * @returns {{ alerts: Array<object>, expired: number }} findings, newest last.
	 */
	function cacheAlerts(rows, nowMs) {
		const alerts = [];
		const minInput = numberOrZero(settings.cache.minInputTokens);
		const streakNeed = Math.max(1, numberOrZero(settings.cache.warnPrefixZeroStreak));
		const ttlMs = Math.max(0, Number(settings.cache.ttlHours) || 0) * 3600 * 1000;
		const since = nowMs - 7 * 86400000;
		let expired = 0;
		for (const row of rows) {
			const samples = (row.samples ?? []).filter((sample) => sample.t >= since).sort((left, right) => left.t - right.t);
			if (samples.length === 0) continue;
			const stats = cacheStatsOf(samples);
			if (stats.hitRate < settings.cache.warnHitRateBelow) continue;
			let streak = 0;
			let previous = null;
			for (const sample of samples) {
				const large = (sample.miss ?? 0) >= minInput;
				if ((sample.hit ?? 0) === 0 && large) {
					streak += 1;
					const gap = previous === null ? 0 : sample.t - previous.t;
					if (ttlMs > 0 && gap > ttlMs) {
						expired += 1;
						if (alerts.length < 8) {
							alerts.push({
								code: 'cache-idle',
								severity: 1,
								sessionId: row.id,
								title: row.title,
								at: sample.t,
								text: `Кэш истёк после паузы ${(gap / 3600000).toFixed(1)} ч: ${row.title ?? row.id}`,
							});
						}
						streak = 0;
					} else if (streak >= streakNeed) {
						if (alerts.length < 8) {
							alerts.push({
								code: 'prefix-unstable',
								severity: 2,
								sessionId: row.id,
								title: row.title,
								at: sample.t,
								text: `Префикс изменился: ${streak} запроса подряд без кэша — ${row.title ?? row.id}`,
							});
						}
						streak = 0;
					}
				} else {
					streak = 0;
				}
				previous = sample;
			}
		}
		return { alerts, expired };
	}

	/**
	 * Group priced requests by the provider that took the money, and summarize
	 * every account.
	 *
	 * The provider prefix of a model id is the account key, so no pattern list is
	 * needed: a model added to a provider tomorrow is billed to that provider
	 * without anyone describing it here.
	 * @param {Array<object>} requests - priced samples carrying `model`, `at`, tokens and money.
	 * @returns {Array<object>} one entry per account, costliest first.
	 */
	function accountSummaries(requests) {
		const monthKey = dayOf(Date.now()).slice(0, 7);
		const map = new Map();
		for (const request of requests) {
			const id = accountIdOf(request.model) || 'local';
			let entry = map.get(id);
			if (entry === undefined) {
				entry = { id, usd: 0, rub: 0, monthUsd: 0, requests: 0, models: new Map() };
				map.set(id, entry);
			}
			entry.usd += request.costUsd;
			entry.rub += request.cost;
			entry.requests += numberOrZero(request.requests) || 1;
			if (dayOf(request.at).slice(0, 7) === monthKey) entry.monthUsd += request.costUsd;
			const model = entry.models.get(request.model) ?? {
				model: request.model, requests: 0, usd: 0, rub: 0, hit: 0, miss: 0, out: 0,
			};
			model.requests += 1;
			model.usd += request.costUsd;
			model.rub += request.cost;
			model.hit += numberOrZero(request.hit);
			model.miss += numberOrZero(request.miss);
			model.out += numberOrZero(request.out);
			entry.models.set(request.model, model);
		}
		const out = [];
		for (const entry of map.values()) {
			const models = [...entry.models.values()]
				.map((model) => ({
					...model,
					usd: round6(model.usd),
					rub: round6(model.rub),
					cacheHitRate: model.hit + model.miss === 0 ? 0 : model.hit / (model.hit + model.miss),
				}))
				.sort((left, right) => right.usd - left.usd);
			const described = accounts.accounts[entry.id];
			if (described !== undefined) {
				out.push({
					...summarizeAccount(described, {
						usd: entry.usd,
						rub: entry.rub,
						monthUsd: entry.monthUsd,
						models,
					}),
					configured: true,
					requests: entry.requests,
				});
				continue;
			}
			// A provider nobody described still appears: its spending is real, it
			// just carries no prepaid balance and shows the market rouble figure.
			out.push({
				id: entry.id,
				title: entry.id,
				note: '',
				plan: { name: '', usdPerMonth: 0, renewDay: 0 },
				rateRub: 0,
				configured: false,
				tokens: { depositedUsd: 0, depositedRub: 0, remainingUsd: 0, remainingRub: 0, overdrawn: false },
				subscription: { depositedUsd: 0, depositedRub: 0, monthlyUsd: 0, renewDay: 0 },
				spentUsd: round6(entry.usd),
				spentRub: round6(entry.rub),
				spentMonthUsd: round6(entry.monthUsd),
				limits: [],
				models,
				rates: {},
				requests: entry.requests,
			});
		}
		// An account described before its first request must still be visible.
		for (const described of Object.values(accounts.accounts)) {
			if (out.some((row) => row.id === described.id)) continue;
			out.push({
				...summarizeAccount(described, { usd: 0, rub: 0, monthUsd: 0, models: [] }),
				configured: true,
				requests: 0,
			});
		}
		return out.sort((left, right) => right.spentUsd - left.spentUsd);
	}

	/**
	 * Ask the `llm` service which providers and models exist right now.
	 *
	 * The list is what the Models settings page shows, so an account can be
	 * described before it has any traffic at all. It is cached for ten minutes:
	 * a provider adapter may go to the network to answer, and the panel is not a
	 * catalogue browser.
	 * @param {any} ctxOf - the injected context.
	 * @returns {Promise<Array<{ id: string, name: string, models: string[] }>>} the catalogue.
	 */
	async function providerCatalog(ctxOf) {
		if (Date.now() - catalogCache.at < 600000) return catalogCache.providers;
		const llm = ctxOf.get('llm');
		if (llm === undefined || typeof llm.listProviders !== 'function') return [];
		let providers = [];
		try {
			providers = llm.listProviders() ?? [];
		} catch {
			return [];
		}
		const out = [];
		for (const provider of providers.slice(0, 16)) {
			const id = String(provider?.id ?? '');
			if (id === '') continue;
			let models = [];
			if (typeof llm.listModels === 'function') {
				try {
					const list = await llm.listModels(id);
					models = (list ?? [])
						.map((model) => String(model?.id ?? ''))
						.filter((model) => model !== '');
				} catch {
					models = [];
				}
			}
			out.push({ id, name: String(provider?.name ?? id), models });
		}
		catalogCache.at = Date.now();
		catalogCache.providers = out;
		return out;
	}

	/**
	 * Recompute every account's deal from this month's list-priced usage.
	 *
	 * A subscription sells an allowance, not a rate per million: what one dollar
	 * of the fee bought is this month's list spend divided by the fee. Recomputing
	 * it here keeps the panel honest as usage grows, without asking the user to do
	 * division. A free account stays free, and an account with no fee or no usage
	 * keeps whatever multiplier it already had.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry.
	 * @returns {Promise<object>} the changed accounts and the refreshed payload.
	 */
	async function actualizeAccounts(ctxOf, query, sessions) {
		const collected = await collectShared(ctxOf, query, sessions);
		const requests = [];
		for (const row of collected.rows) {
			if (row.grouped === true) continue;
			for (const request of priceSamples(row).requests) requests.push(request);
		}
		const summaries = accountSummaries(requests);
		const monthKey = dayOf(Date.now()).slice(0, 7);
		const next = {};
		const changed = [];
		for (const [id, account] of Object.entries(accounts.accounts)) {
			const spend = summaries.find((entry) => entry.id === id);
			const purse = purseOf(account);
			const fee = purse.subscription.monthlyUsd > 0
				? purse.subscription.monthlyUsd
				: purse.subscription.usd > 0 ? purse.subscription.usd : numberOrZero(account.plan?.usdPerMonth);
			const monthUsd = numberOrZero(spend?.monthUsd);
			// What the plan buys is its declared allowance, so the declared limit
			// divided by the fee is the value. Usage only speaks when no allowance
			// was declared: then what came out of the month is all there is to go by.
			const allowance = Math.max(
				...((account.limits ?? []).map((limit) => numberOrZero(limit.usd)) ?? [0]),
				0,
			);
			let multiplier = numberOrZero(account.deal?.multiplier);
			if (fee > 0 && allowance > 0) multiplier = Math.round((allowance / fee) * 100) / 100;
			else if (fee > 0 && monthUsd > 0) multiplier = Math.round((monthUsd / fee) * 100) / 100;
			// A published per-model allowance is exact, so it replaces the guess
			// for every model this account actually ran.
			const models = { ...(account.deal?.models ?? {}) };
			const filled = [];
			for (const entry of spend?.models ?? []) {
				const usd = allowanceFor(entry.model);
				if (usd === undefined || models[entry.model] === usd) continue;
				models[entry.model] = usd;
				filled.push({ model: entry.model, allowanceUsd: usd });
			}
			// The headline multiplier is the best deal in the plan, because that
			// is the number a person quotes when describing what they bought.
			if (fee > 0) {
				for (const usd of Object.values(models)) {
					if (numberOrZero(usd) <= 0) continue;
					multiplier = Math.max(multiplier, Math.round((usd / fee) * 100) / 100);
				}
			}
			next[id] = { ...account, deal: { free: account.deal?.free === true, multiplier, models } };
			if (multiplier !== numberOrZero(account.deal?.multiplier) || filled.length > 0) {
				changed.push({ id, multiplier, monthUsd: round6(monthUsd), feeUsd: round6(fee), allowanceUsd: round6(allowance), models: filled });
			}
		}
		const saved = await saveAccounts({ version: ACCOUNTS_VERSION, accounts: next });
		if (saved.ok !== true) return saved;
		return { ok: true, changed, monthKey, ...(await accountsPayload(ctxOf)) };
	}

	/**
	 * The accounts document as the panel reads it.
	 * @param {any} ctxOf - the injected context.
	 * @returns {Promise<object>} accounts, the provider catalogue, and the file in use.
	 */
	/**
	 * Price each account from its models, not from one account-wide multiplier.
	 *
	 * A subscription whose models differ twentyfold has no single ratio, so the
	 * wallet figure is the sum of what every Session's models really cost.
	 * @param {Array<object>} summaries - account summaries.
	 * @param {Array<object>} rows - priced panel rows.
	 * @returns {Array<object>} the same summaries with wallet figures filled in.
	 */
	function withWallet(summaries, rows) {
		const wallet = new Map();
		const list = new Map();
		for (const row of rows ?? []) {
			if (row.grouped === true) continue;
			for (const entry of row.accounts ?? []) {
				wallet.set(entry.id, numberOrZero(wallet.get(entry.id)) + numberOrZero(entry.costRealUsd));
				list.set(entry.id, numberOrZero(list.get(entry.id)) + numberOrZero(entry.costUsd));
			}
		}
		return summaries.map((summary) => {
			if (wallet.has(summary.id) !== true) return summary;
			const realUsd = round6(numberOrZero(wallet.get(summary.id)));
			const spentUsd = round6(numberOrZero(list.get(summary.id)));
			const rate = numberOrZero(summary.rateRub);
			return {
				...summary,
				deal: {
					...(summary.deal ?? {}),
					// The older fields stay for any reader that only knows them.
					realUsd,
					realRub: round6(rate > 0 ? realUsd * rate : realUsd),
					savedUsd: round6(Math.max(0, spentUsd - realUsd)),
					savedRub: round6(Math.max(0, spentUsd - realUsd) * (rate > 0 ? rate : 1)),
				},
			};
		});
	}

	async function accountsPayload(ctxOf, collected) {
		const providers = await providerCatalog(ctxOf);
		// What each account really drew from its wallet, priced model by model:
		// the account-wide multiplier could not express a plan whose models
		// differ twentyfold.
		const wallet = new Map();
		for (const row of collected?.rows ?? []) {
			if (row.grouped === true) continue;
			for (const entry of row.accounts ?? []) {
				wallet.set(entry.id, numberOrZero(wallet.get(entry.id)) + numberOrZero(entry.costRealUsd));
			}
		}
		const spent = new Map();
		for (const row of collected?.rows ?? []) {
			if (row.grouped === true) continue;
			for (const entry of row.accounts ?? []) {
				spent.set(entry.id, numberOrZero(spent.get(entry.id)) + numberOrZero(entry.costUsd));
			}
		}
		return {
			accounts: Object.values(accounts.accounts).map((account) => ({
				...account,
				purse: purseOf(account),
				...(wallet.has(account.id) ? {
					deal: {
						...(account.deal ?? {}),
						realUsd: round6(numberOrZero(wallet.get(account.id))),
						savedUsd: round6(Math.max(0, numberOrZero(spent.get(account.id)) - numberOrZero(wallet.get(account.id)))),
					},
				} : {}),
			})),
			providers,
			files: { accounts: accountsPath },
			reset: accountsReset,
			error: accountsError,
			servedAt: Date.now(),
		};
	}

	/**
	 * The monthly billing cycle of a subscription whose reset instant is known.
	 *
	 * The cycle runs from the same instant one month earlier to the reset; the
	 * elapsed share turns the current usage into a linear end-of-cycle forecast.
	 * @param {{ percent?: number, resetsAt?: string }} monthly - vendor monthly window.
	 * @param {number} nowMs - current time.
	 * @returns {object | null} cycle bounds, percentages and speed, or null.
	 */
	function goCycleOf(monthly, nowMs) {
		const endAt = Date.parse(String(monthly?.resetsAt ?? ''));
		if (!Number.isFinite(endAt)) return null;
		const start = new Date(endAt);
		start.setUTCMonth(start.getUTCMonth() - 1);
		const startAt = start.getTime();
		if (!Number.isFinite(startAt) || endAt <= startAt) return null;
		const total = endAt - startAt;
		const elapsed = Math.min(Math.max(nowMs - startAt, 0), total);
		const percent = numberOrZero(monthly?.percent);
		const daysTotal = total / 86400000;
		const daysElapsed = elapsed / 86400000;
		const fraction = elapsed / total;
		return {
			startAt,
			endAt,
			percent,
			forecastPercent: fraction > 0 ? percent / fraction : percent,
			avgPerDay: daysElapsed > 0 ? percent / daysElapsed : 0,
			daysElapsed,
			daysTotal,
		};
	}

	/**
	 * Day-by-day usage of the OpenCode Go cycle, ending on the vendor's figure.
	 *
	 * The vendor endpoint exposes only the current monthly percentage, so the
	 * shape of the curve comes from this plugin's own per-model, per-day usage
	 * weighted by each model's monthly allowance, scaled so the last point lands
	 * exactly on the vendor's number. Days after today carry a straight forecast.
	 * @param {object} collected - folded usage rows.
	 * @param {object} cycle - the cycle from {@link goCycleOf}.
	 * @param {number} nowMs - current time.
	 * @returns {Array<{ day: string, at: number, usage: number | null, forecast: number | null }>} points.
	 */
	function goSeriesOf(collected, cycle, nowMs) {
		const startDay = dayOf(cycle.startAt);
		const today = dayOf(nowMs);
		const endDay = dayOf(cycle.endAt);
		const dayPct = new Map();
		for (const row of collected?.rows ?? []) {
			if (row.grouped === true) continue;
			for (const bucket of row.byModel ?? []) {
				const model = String(bucket.model ?? '');
				if (!model.startsWith('opencode-go/')) continue;
				const allowance = allowanceFor(model);
				if (allowance === undefined || allowance <= 0) continue;
				for (const day of bucket.days ?? []) {
					if (day.day < startDay || day.day > today) continue;
					const priced = costOfBucket(model, day, day.day);
					if (!priced.priced) continue;
					dayPct.set(day.day, numberOrZero(dayPct.get(day.day)) + (priced.costUsd / allowance) * 100);
				}
			}
		}
		const allDays = [];
		const cursor = new Date(`${startDay}T12:00:00`);
		for (let guard = 0; guard < 400; guard += 1) {
			const key = dayOf(cursor.getTime());
			if (key > endDay) break;
			allDays.push(key);
			cursor.setDate(cursor.getDate() + 1);
		}
		if (allDays.length === 0) return [];
		let localTotal = 0;
		for (const value of dayPct.values()) localTotal += value;
		const scale = localTotal > 0 ? cycle.percent / localTotal : 0;
		const todayIndex = allDays.indexOf(today);
		const lastIndex = allDays.length - 1;
		const series = [];
		let running = 0;
		for (let index = 0; index < allDays.length; index += 1) {
			const day = allDays[index];
			const at = Date.parse(`${day}T12:00:00`);
			if (todayIndex === -1 || index <= todayIndex) {
				running += numberOrZero(dayPct.get(day));
				const isToday = index === todayIndex;
				const usage = isToday ? cycle.percent : Math.min(cycle.percent, running * scale);
				series.push({ day, at, usage: Number(usage.toFixed(2)), forecast: isToday ? Number(cycle.percent.toFixed(2)) : null });
			} else {
				const span = Math.max(1, lastIndex - todayIndex);
				const fraction = (index - todayIndex) / span;
				const forecast = cycle.percent + (cycle.forecastPercent - cycle.percent) * fraction;
				series.push({ day, at, usage: null, forecast: Number(forecast.toFixed(2)) });
			}
		}
		if (todayIndex === -1 && series.length > 0) series[series.length - 1].usage = Number(cycle.percent.toFixed(2));
		return series;
	}

	/**
	 * OpenCode Go's live limits, the monthly cycle it is in and the curve.
	 *
	 * The vendor endpoint is asked at most once a minute (or on demand with
	 * `refresh`); its last answer is reused while it cannot be reached.
	 * @param {object} collected - folded usage rows.
	 * @param {boolean} refresh - bypass the in-memory cache.
	 * @returns {Promise<object>} limits, cycle, curve and balance.
	 */
	async function goUsagePayload(collected, refresh) {
		const now = Date.now();
		let error = '';
		if (refresh === true || goUsageCache.usage === null || now - goUsageCache.at > GO_USAGE_TTL_MS) {
			const key = await opencodeGoKey();
			if (key === null) {
				error = 'no-key';
			} else {
				try {
					const payload = await fetchJson(GO_USAGE_API, {
						headers: { authorization: `Bearer ${key}` },
						timeoutMs: 10000,
					});
					const usage = payload?.usage;
					if (usage === null || typeof usage !== 'object' || typeof usage?.monthly?.percent !== 'number') {
						error = 'shape';
					} else {
						goUsageCache.usage = usage;
						goUsageCache.at = Date.now();
						goUsageCache.updatedAt = goUsageCache.at;
						try {
							await mkdir(storageDir, { recursive: true });
							await writeFile(join(storageDir, 'go-usage.json'),
								JSON.stringify({ updatedAt: goUsageCache.updatedAt, usage }, null, '\t'), 'utf8');
						} catch {
							// A cache write is a convenience only.
						}
					}
				} catch (cause) {
					error = `fetch: ${cause instanceof Error ? cause.message : String(cause)}`;
				}
			}
		}
		const usage = goUsageCache.usage;
		const cycle = usage === null ? null : goCycleOf(usage.monthly, now);
		if (cycle !== null) cycle.series = goSeriesOf(collected, cycle, now);
		return {
			available: accounts.accounts['opencode-go'] !== undefined,
			usage: usage ?? null,
			cycle,
			balanceUsd: 0,
			error: error !== '' ? error : null,
			updatedAt: goUsageCache.updatedAt,
			servedAt: Date.now(),
		};
	}

	/**
	 * Validate and persist an accounts document.
	 *
	 * The whole map is replaced, not merged: the panel edits the document it was
	 * given, so a deleted account must actually disappear.
	 * @param {unknown} body - the browser's document.
	 * @returns {Promise<{ ok: boolean, errors?: Array<object>, document?: object }>} the outcome.
	 */
	async function saveAccounts(body) {
		const { accounts: next, errors } = normalizeAccounts(body);
		if (errors.length > 0) return { ok: false, errors };
		const document = { version: ACCOUNTS_VERSION, accounts: next };
		const run = accountsSaving.then(async () => {
			await saveAccountsFile(accountsPath, document);
			accounts = document;
			accountsReset = false;
			accountsError = '';
		});
		accountsSaving = run.catch(() => {});
		try {
			await run;
		} catch (error) {
			return { ok: false, errors: [{ account: '', field: '', message: String(error?.message ?? error) }] };
		}
		return { ok: true, document };
	}

	/**
	 * Aggregate every request sample into the statistics panel's answer.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @returns {Promise<object>} totals, extremes, per-model and per-session rollups.
	 */
	async function statsPayload(ctxOf, query, sessions) {
		const startedAt = performance.now();
		const collected = await collectShared(ctxOf, query, sessions);
		const rows = collected.rows.filter((row) => row.grouped !== true);
		const titles = new Map(rows.map((row) => [row.id, row.title]));
		const dayMap = new Map();
		const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, requests: 0, costUsd: 0, cost: 0, costCny: 0 }));
		const modelMap = new Map();
		const sessionsOut = [];
		const all = [];
		let totalUsd = 0;
		let total = 0;
		let totalCny = 0;
		for (const row of rows) {
			const { requests, stats } = priceSamples(row);
			for (const request of requests) {
				request.sessionId = row.id;
				request.title = row.title;
			}
			if (requests.length > 0) all.push(...requests);
			const hit = requests.reduce((sum, request) => sum + request.hit, 0);
			const miss = requests.reduce((sum, request) => sum + request.miss, 0);
			sessionsOut.push({
				id: row.id,
				title: row.title,
				chat: row.chat === true,
				folder: row.folder ?? null,
				requests: stats.count,
				costUsd: stats.totalUsd,
				cost: stats.total,
				costCny: stats.totalCny,
				avgUsd: stats.avgUsd,
				maxUsd: stats.maxUsd,
				minUsd: stats.minUsd,
				medianUsd: stats.medianUsd,
				cacheHitRate: hit + miss === 0 ? 0 : hit / (hit + miss),
				createdAt: row.createdAt,
				lastActivity: row.lastActivity,
				turns: numberOrZero(row.turns),
				contextWindow: numberOrZero(row.contextWindow),
				promptTokens: numberOrZero(row.promptTokens),
				model: row.model,
				subagent: row.subagent === true,
				parentSession: row.parentSession ?? null,
			});
			for (const request of requests) {
				const day = dayOf(request.at);
				const entry = dayMap.get(day) ?? { day, requests: 0, costUsd: 0, cost: 0, costCny: 0 };
				entry.requests += 1;
				entry.costUsd += request.costUsd;
				entry.cost += request.cost;
				entry.costCny += request.costCny;
				dayMap.set(day, entry);
				const hour = new Date(request.at).getHours();
				hours[hour].requests += 1;
				hours[hour].costUsd += request.costUsd;
				hours[hour].cost += request.cost;
				hours[hour].costCny += request.costCny;
				totalUsd += request.costUsd;
				total += request.cost;
				totalCny += request.costCny;
				let bucket = modelMap.get(request.model);
				if (bucket === undefined) {
					bucket = {
						model: request.model, requests: 0, hit: 0, miss: 0, outputTokens: 0,
						costUsd: 0, cost: 0, costCny: 0, maxUsd: 0, sessions: new Map(),
					};
					modelMap.set(request.model, bucket);
				}
				bucket.requests += 1;
				bucket.hit += request.hit;
				bucket.miss += request.miss;
				bucket.outputTokens += request.out;
				bucket.costUsd += request.costUsd;
				bucket.cost += request.cost;
				bucket.costCny += request.costCny;
				if (request.costUsd > bucket.maxUsd) bucket.maxUsd = request.costUsd;
				const member = bucket.sessions.get(row.id) ?? {
					id: row.id, title: row.title, chat: row.chat === true,
					requests: 0, costUsd: 0, cost: 0, costCny: 0, hit: 0, miss: 0,
				};
				member.requests += 1;
				member.costUsd += request.costUsd;
				member.cost += request.cost;
				member.costCny += request.costCny;
				member.hit += request.hit;
				member.miss += request.miss;
				bucket.sessions.set(row.id, member);
			}
		}
		let max = null;
		let min = null;
		for (const request of all) {
			if (max === null || request.costUsd > max.costUsd) max = request;
			if (request.costUsd > 0 && (min === null || request.costUsd < min.costUsd)) min = request;
		}
		all.sort((left, right) => left.at - right.at);
		const timelines = groupTimelines(all);
		const recentRequests = all.slice(-800).reverse().map((request) => ({
			at: request.at,
			sessionId: request.sessionId,
			title: request.title ?? null,
			model: request.model,
			hit: request.hit,
			miss: request.miss,
			out: request.out,
			costUsd: request.costUsd,
			cost: request.cost,
			costCny: request.costCny,
		}));
		const extreme = (request) => (request === null ? null : {
			at: request.at,
			model: request.model,
			costUsd: request.costUsd,
			cost: request.cost,
			costCny: request.costCny,
			sessionId: request.sessionId,
			title: request.title ?? titles.get(request.sessionId) ?? null,
		});
		const hit = all.reduce((sum, request) => sum + request.hit, 0);
		const miss = all.reduce((sum, request) => sum + request.miss, 0);
		const cache = cacheAlerts(rows, Date.now());
		return {
			generatedAt: Date.now(),
			timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
			totals: {
				requests: all.length,
				costUsd: round6(totalUsd),
				cost: round6(total),
				costCny: round6(totalCny),
				hitTokens: hit,
				missTokens: miss,
				cacheHitRate: hit + miss === 0 ? 0 : hit / (hit + miss),
			},
			requestStats: {
				count: all.length,
				avgUsd: all.length === 0 ? 0 : round6(totalUsd / all.length),
				maxUsd: max === null ? 0 : max.costUsd,
				minUsd: min === null ? 0 : min.costUsd,
				medianUsd: round6(median(all.map((request) => request.costUsd))),
				max: extreme(max),
				min: extreme(min),
			},
			models: [...modelMap.values()].map((bucket) => ({
				model: bucket.model,
				requests: bucket.requests,
				hit: bucket.hit,
				miss: bucket.miss,
				outputTokens: bucket.outputTokens,
				costUsd: round6(bucket.costUsd),
				cost: round6(bucket.cost),
				costCny: round6(bucket.costCny),
				maxUsd: bucket.maxUsd,
				avgUsd: bucket.requests === 0 ? 0 : round6(bucket.costUsd / bucket.requests),
				cacheHitRate: bucket.hit + bucket.miss === 0 ? 0 : bucket.hit / (bucket.hit + bucket.miss),
				sessions: [...bucket.sessions.values()]
					.map((member) => ({
						...member,
						costUsd: round6(member.costUsd),
						cost: round6(member.cost),
						costCny: round6(member.costCny),
						cacheHitRate: member.hit + member.miss === 0 ? 0 : member.hit / (member.hit + member.miss),
					}))
					.sort((left, right) => right.costUsd - left.costUsd),
			})).sort((left, right) => right.costUsd - left.costUsd),
			sessions: sessionsOut,
			accounts: withWallet(accountSummaries(all), collected.rows),
			days: [...dayMap.values()].sort((left, right) => left.day.localeCompare(right.day)).slice(-30),
			heat: heatOf(dayMap, 365),
			timelines,
			recentRequests,
			hours,
			cache: {
				hitRate: hit + miss === 0 ? 0 : hit / (hit + miss),
				alerts: cache.alerts,
				expired: cache.expired,
			},
			timings: { total: Math.round(performance.now() - startedAt) },
			fx: effectiveFx(dayOf(Date.now())).rate,
			cnyPerUsd: cnyPerUsdOf(dayOf(Date.now())),
			servedAt: Date.now(),
		};
	}

	/**
	 * One Session's request timeline, priced.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @param {string} id - Session or chat id.
	 * @returns {Promise<object>} the timeline, its summary, and per-model shares.
	 */
	async function historyPayload(ctxOf, query, sessions, id) {
		const collected = await collectShared(ctxOf, query, sessions);
		const row = collected.rows.find((item) => item.id === id);
		if (row === undefined) return { found: false };
		const { requests, stats } = priceSamples(row);
		const models = new Map();
		for (const request of requests) {
			const bucket = models.get(request.model) ?? {
				model: request.model, requests: 0, hit: 0, miss: 0, outputTokens: 0, costUsd: 0, cost: 0, costCny: 0,
			};
			bucket.requests += 1;
			bucket.hit += request.hit;
			bucket.miss += request.miss;
			bucket.outputTokens += request.out;
			bucket.costUsd += request.costUsd;
			bucket.cost += request.cost;
			bucket.costCny += request.costCny;
			models.set(request.model, bucket);
		}
		// The composer receipt sums the whole branch; the history states the same
		// tree, so a chat does not look cheaper here than in the composer.
		const byId = new Map(collected.rows.map((entry) => [entry.id, entry]));
		const base = row.grouped === true
			? collected.rows.find((entry) => entry.chat === true && (entry.children ?? []).includes(row.id)) ?? row
			: row;
		const stack = [{ id: base.id, count: true }];
		/** Session id to whether its own usage adds to the sum. */
		const counted = new Map();
		while (stack.length > 0) {
			const step = stack.pop();
			if (counted.has(step.id)) continue;
			counted.set(step.id, step.count);
			const entry = byId.get(step.id);
			if (entry === undefined) continue;
			// A chat row already sums its members, so they are walked, not added.
			for (const child of entry.children ?? []) stack.push({ id: child, count: entry.chat !== true });
		}
		const chatSum = blankSum();
		const agentsSum = blankSum();
		const totalSum = blankSum();
		let agentsCount = 0;
		for (const [entryId, count] of counted) {
			const entry = byId.get(entryId);
			if (entry === undefined || count !== true) continue;
			addToSum(totalSum, entry);
			if (entryId === base.id) {
				addToSum(chatSum, entry);
				continue;
			}
			if (entry.subagent === true) agentsCount += 1;
			addToSum(agentsSum, entry);
		}
		return {
			found: true,
			rollup: {
				sessions: counted.size,
				subagents: agentsCount,
				chat: roundSum(chatSum),
				agents: roundSum(agentsSum),
				total: roundSum(totalSum),
			},
			session: {
				id: row.id,
				title: row.title,
				chat: row.chat === true,
				createdAt: row.createdAt,
				lastActivity: row.lastActivity,
				turns: numberOrZero(row.turns),
				contextWindow: numberOrZero(row.contextWindow),
				promptTokens: numberOrZero(row.promptTokens),
				model: row.model,
			},
			stats: {
				...stats,
				cacheHitRate: stats.count === 0 ? 0 : requests.reduce((sum, request) => sum + request.hit, 0)
					/ Math.max(1, requests.reduce((sum, request) => sum + request.hit + request.miss, 0)),
			},
			requests: requests.slice(-5000),
			truncated: requests.length > 5000,
			models: [...models.values()].map((bucket) => ({
				...bucket,
				costUsd: round6(bucket.costUsd),
				cost: round6(bucket.cost),
				costCny: round6(bucket.costCny),
				cacheHitRate: bucket.hit + bucket.miss === 0 ? 0 : bucket.hit / (bucket.hit + bucket.miss),
			})).sort((left, right) => right.costUsd - left.costUsd),
			composition: await compositionOf(ctxOf, query, id, row),
			branchComposition: await branchCompositionOf(ctxOf, query, base, byId, counted),
			servedAt: Date.now(),
		};
	}

	/**
	 * What each Turn of one Session cost, for the price chip in the chat feed.
	 *
	 * The feed renders a Turn before anyone can say what it billed, so this reads
	 * the same journal the statistics do and groups the priced requests by Turn.
	 * Inherited events (a forked chat) are skipped, exactly like the sessions
	 * table, so a copy never repeats the parent's bill.
	 * @param {object} query - the `sessionQuery` service.
	 * @param {string} id - Session id.
	 * @returns {object} per-Turn money plus the prompt preview its tooltip shows.
	 */
	async function turnsPayload(query, id) {
		const snapshot = await query.readSession(id);
		const allEvents = Array.isArray(snapshot?.events) ? snapshot.events : [];
		const inheritedEvents = Math.max(0, snapshot?.inheritedEventCount ?? 0);
		const events = inheritedEvents > 0 ? allEvents.slice(inheritedEvents) : allEvents;
		const folded = foldUsage(events);
		/** Turn number to its running bucket. */
		const byTurn = new Map();
		const bucketFor = (turn) => {
			let bucket = byTurn.get(turn);
			if (bucket === undefined) {
				bucket = {
					turn,
					requests: 0,
					toolCalls: 0,
					hit: 0,
					miss: 0,
					out: 0,
					costUsd: 0,
					cost: 0,
					costCny: 0,
					unpriced: 0,
					at: 0,
					userAt: 0,
					prompt: '',
					model: null,
				};
				byTurn.set(turn, bucket);
			}
			return bucket;
		};
		for (const sample of folded.samples) {
			const turn = typeof sample.turn === 'number' ? sample.turn : -1;
			if (turn < 0) continue;
			const priced = costOfSample(sample.model, sample);
			const bucket = bucketFor(turn);
			bucket.requests += 1;
			bucket.hit += priced.hit;
			bucket.miss += priced.miss;
			bucket.out += priced.out;
			bucket.costUsd += priced.costUsd;
			bucket.cost += priced.cost;
			bucket.costCny += priced.costCny;
			if (priced.priced !== true) bucket.unpriced += priced.hit + priced.miss + priced.out;
			if (bucket.model === null) bucket.model = sample.model;
			if (priced.at > bucket.at) bucket.at = priced.at;
		}
		/** A prompt seen before its Turn opened, waiting for the Turn number. */
		let pending = '';
		let lastTurn = -1;
		for (const event of events) {
			const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0;
			if (event.type === 'user/message') {
				// Only a human turn opens the exchange; harness notes ride the same
				// event type and would otherwise be quoted as if the user typed them.
				if (event.data?.source?.kind === 'user') pending = previewText(event.data);
				continue;
			}
			const declared = typeof event.data?.turn === 'number' ? event.data.turn : -1;
			const turn = declared >= 0 ? declared : lastTurn;
			if (turn < 0) continue;
			lastTurn = turn;
			if (event.type === 'tool/call') bucketFor(turn).toolCalls += 1;
			if (pending !== '') {
				const bucket = bucketFor(turn);
				if (bucket.prompt === '') bucket.prompt = pending;
				if (bucket.userAt === 0) bucket.userAt = time;
				pending = '';
			}
		}
		const turns = [...byTurn.values()]
			.map((bucket) => ({
				...bucket,
				costUsd: round6(bucket.costUsd),
				cost: round6(bucket.cost),
				costCny: round6(bucket.costCny),
			}))
			.sort((left, right) => left.turn - right.turn);
		return {
			found: true,
			sessionId: id,
			inheritedEvents,
			turns,
			servedAt: Date.now(),
		};
	}

	/**
	 * The opening words of one message, for a tooltip.
	 * @param {object} data - the `user/message` payload.
	 * @returns {string} at most 160 characters of its text.
	 */
	function previewText(data) {
		const blocks = Array.isArray(data?.content) ? data.content : [];
		for (const block of blocks) {
			const text = block !== null && typeof block === 'object' && block.type === 'text' ? block.text : undefined;
			if (typeof text === 'string' && text.trim() !== '') {
				return text.trim().replace(/\s+/gu, ' ').slice(0, 160);
			}
		}
		return '';
	}

	/**
	 * Roughly how many tokens a piece of text carries.
	 *
	 * The same rule the built-in meter uses: four characters to a token, plus a
	 * little for the wrapper every message carries. It is an estimate, and the
	 * panel says so; the bill itself always comes from the provider's usage.
	 * @param {string} text - the text to measure.
	 * @returns {number} estimated tokens.
	 */
	function estimateTextTokens(text) {
		return typeof text === 'string' && text !== '' ? Math.ceil(text.length / 4) : 0;
	}

	/**
	 * Estimate the tokens of a message's content blocks.
	 * @param {unknown} blocks - the content array, as the journal stores it.
	 * @returns {number} estimated tokens.
	 */
	function estimateContentTokens(blocks) {
		if (!Array.isArray(blocks) || blocks.length === 0) return 0;
		let chars = 0;
		for (const block of blocks) {
			const text = block !== null && typeof block === 'object' && block.type === 'text' ? block.text : undefined;
			if (typeof text === 'string') chars += text.length;
			else {
				try {
					chars += JSON.stringify(block)?.length ?? 0;
				} catch {
					chars += 0;
				}
			}
		}
		return Math.ceil(chars / 4) + 4;
	}

	/**
	 * Split one assistant message into what it thought and what it said.
	 * @param {unknown} blocks - the content array, as the journal stores it.
	 * @returns {{ total: number, reasoning: number, answer: number }} estimated tokens.
	 */
	function splitAssistantTokens(blocks) {
		if (!Array.isArray(blocks) || blocks.length === 0) return { total: 0, reasoning: 0, answer: 0 };
		let reasoning = 0;
		let answer = 0;
		for (const block of blocks) {
			if (block === null || typeof block !== 'object') continue;
			const text = typeof block.text === 'string' ? block.text : '';
			if (text === '') continue;
			if (block.type === 'reasoning') reasoning += text.length;
			else answer += text.length;
		}
		return {
			total: Math.ceil((reasoning + answer) / 4) + 4,
			reasoning: reasoning === 0 ? 0 : Math.ceil(reasoning / 4) + 4,
			answer: answer === 0 ? 0 : Math.ceil(answer / 4) + 4,
		};
	}

	/**
	 * Name the source that put a message into the prompt.
	 *
	 * Everything the agent did not read from the user is a skill body, an
	 * instruction file, or a harness reminder. Lumping them together hides the one
	 * bill a user can actually edit — their own AGENTS.md, paid on every request.
	 * @param {any} source - the message's `source` field.
	 * @param {unknown} content - its content blocks.
	 * @returns {{ key: string, kind: string }} the bucket to bill, and its kind.
	 */
	function injectLabelOf(source, content) {
		if (source?.kind === 'skill-invocation') {
			const name = typeof source.name === 'string' && source.name !== '' ? source.name : 'skill';
			return { key: `skill:${name}`, kind: 'skill' };
		}
		let text = '';
		if (Array.isArray(content)) {
			for (const block of content) {
				if (block !== null && typeof block === 'object' && typeof block.text === 'string') text += `${block.text}\n`;
			}
		}
		const instructions = /Instructions from:\s*([^\n]+)/u.exec(text);
		if (instructions !== null) return { key: `file:${instructions[1].trim()}`, kind: 'file' };
		if (text.includes('<system-reminder>')) return { key: 'reminder', kind: 'reminder' };
		if (/^(?:Agent \S+ sent a message|Background subagent)/u.test(text.trim())) return { key: 'agent', kind: 'agent' };
		const kind = typeof source?.kind === 'string' && source.kind !== '' ? source.kind : 'context';
		return { key: kind, kind };
	}

	/** The categories the split bar draws, in reading order. */
	const COMPOSITION_CATEGORIES = ['system', 'tools', 'user', 'inject', 'skill', 'assistant', 'results', 'reasoning', 'answer'];

	/** Prefix families a tool name belongs to, so the bill can be read in words. */
	const TOOL_GROUPS = [
		['read', ['read', 'read_image', 'glob', 'grep', 'modlens_read_image']],
		['edit', ['write', 'edit', 'apply_patch']],
		['shell', ['pwsh', 'bash', 'run_code', 'repl', 'terminal_']],
		['browser', ['browser_']],
		['web', ['web_search', 'web_fetch', 'web_call']],
		['agents', ['subagent', 'spawn_teammate', 'send_message', 'wait_agent', 'list_agents', 'interrupt_agent', 'list_subagent_models', 'workflow', 'job_', 'team_task_']],
		['schedule', ['schedule_']],
		['ui', ['render_ui', 'validate_dsh_ui', 'present', 'ask_user_question', 'preview_page', 'look_design', 'check_design', 'compare_design', 'find_photos', 'pick_style', 'extract_design_system', 'save_frame', 'handoff_design', 'guizang_']],
		['system', ['skill', 'todo_write', 'create_goal', 'update_goal', 'get_goal', 'compress', 'cordis_', 'session_', 'plugin_manager', 'plugin_market', 'lsp', 'acp_']],
	];

	/**
	 * Which family a tool belongs to, in plain words.
	 * @param {string} name - the wire name of the tool.
	 * @returns {string} a `TOOL_GROUPS` key, or `other`.
	 */
	function toolGroupOf(name) {
		const key = typeof name === 'string' ? name : '';
		for (const [group, prefixes] of TOOL_GROUPS) {
			for (const prefix of prefixes) {
				if (prefix.endsWith('_') ? key.startsWith(prefix) : key === prefix) return group;
			}
		}
		return 'other';
	}

	/**
	 * Sum the tool bill by family, so a person reads "терминал — 60 ₽" not a list.
	 * @param {Array<object>} toolRows - priced tool rows.
	 * @param {number} totalUsd - the Session's whole bill.
	 * @returns {Array<object>} group rows, costliest first.
	 */
	function groupTools(toolRows, totalUsd) {
		const groups = new Map();
		for (const tool of toolRows) {
			const key = tool.group ?? toolGroupOf(tool.name);
			const entry = groups.get(key) ?? { key, tools: 0, calls: 0, tokens: 0, resultTokens: 0, cost: 0, costUsd: 0, costCny: 0 };
			entry.tools += 1;
			entry.calls += tool.calls;
			entry.tokens += tool.tokens;
			entry.resultTokens += tool.resultTokens;
			entry.cost += tool.cost;
			entry.costUsd += tool.costUsd;
			entry.costCny += tool.costCny;
			groups.set(key, entry);
		}
		return [...groups.values()]
			.map((entry) => ({ ...entry, share: totalUsd === 0 ? 0 : entry.costUsd / totalUsd }))
			.sort((left, right) => right.costUsd - left.costUsd);
	}

	/** Newest composition per Session key, so reopening the panel is instant. */
	const compositionCache = new Map();

	/**
	 * Where a Session's money went: tokens regrouped by what they carried.
	 *
	 * The provider bills one prompt as a whole, so the split cannot be read off
	 * the bill; it is reconstructed from the journal: the prefix (system prompt
	 * and tool schemas) is measured from the request header, the share of the
	 * conversation is counted from the messages the agent actually sent, and the
	 * session's own bill is then divided by those shares. The output half of the
	 * bill is its own category — it was never input.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the Session query service.
	 * @param {string} id - the listed Session id.
	 * @param {object} row - its priced row, carrying this Session's samples.
	 * @returns {Promise<object|null>} the composition, or null when unreadable.
	 */
	async function compositionOf(ctxOf, query, id, row) {
		const stamp = `${id}:${(row.samples ?? []).length}:${row.modelRequests ?? 0}:${row.inputTokens ?? 0}:${row.outputTokens ?? 0}`;
		const hit = compositionCache.get(stamp);
		if (hit !== undefined) return hit;
		let events = [];
		let inherited = 0;
		try {
			const snapshot = await query.readSession(id);
			const all = snapshot?.events ?? [];
			inherited = Math.max(0, snapshot?.inheritedEventCount ?? 0);
			// The inherited prefix belongs to the parent's bill, never to this one.
			events = inherited > 0 ? all.slice(inherited) : all;
		} catch {
			return null;
		}
		/** Tokens of the conversation, by the kind of thing that carried them. */
		const message = { user: 0, inject: 0, skill: 0, assistant: 0, results: 0 };
		/** Tokens the model itself produced, split by what they were for. */
		let reasoningTokens = 0;
		let answerTokens = 0;
		const tools = new Map();
		const calls = new Map();
		/** What the injected half of the prompt was made of, by source name. */
		const injectDetail = new Map();
		let systemTokens = 0;
		let toolsTokens = 0;
		let model = typeof row.model === 'string' ? row.model : null;
		const priced = [];
		for (const event of events) {
			const data = event?.data ?? {};
			if (event?.type === 'model/selection') {
				const next = data.model ?? data.config?.model;
				if (typeof next === 'string' && next !== '') model = next;
				continue;
			}
			if (event?.type === 'system/message') {
				// The system prompt is sent afresh every request, so the newest one
				// is what the prefix costs; earlier ones only carried extra reminders.
				systemTokens = estimateContentTokens(data.message?.content);
				continue;
			}
			if (event?.type === 'request/header') {
				const header = data.header ?? {};
				const config = header.config ?? {};
				if (typeof config.model === 'string' && config.model !== '') model = config.model;
				toolsTokens = 0;
				for (const tool of Array.isArray(header.tools) ? header.tools : []) {
					let size = 0;
					try {
						size = Math.ceil(JSON.stringify(tool).length / 4) + 4;
					} catch {
						size = 0;
					}
					toolsTokens += size;
					const name = typeof tool?.name === 'string' && tool.name !== '' ? tool.name : '?';
					const entry = tools.get(name) ?? { name, plugin: null, tokens: 0, calls: 0, resultTokens: 0 };
					entry.tokens = size;
					if (typeof tool?.plugin === 'string' && tool.plugin !== '') entry.plugin = tool.plugin;
					tools.set(name, entry);
				}
				continue;
			}
			if (event?.type === 'tool/call') {
				const name = typeof data.name === 'string' && data.name !== ''
					? data.name
					: typeof data.tool?.name === 'string' ? data.tool.name : null;
				const callId = typeof data.callId === 'string' ? data.callId : data.id;
				if (name !== null) {
					const entry = tools.get(name) ?? { name, plugin: null, tokens: 0, calls: 0, resultTokens: 0 };
					entry.calls += 1;
					tools.set(name, entry);
					if (typeof callId === 'string') calls.set(callId, name);
				}
				continue;
			}
			if (event?.type === 'tool/result') {
				const messageBlock = data.message !== null && typeof data.message === 'object' ? data.message : data;
				const callId = messageBlock?.source?.callId ?? data.callId;
				const tokens = estimateContentTokens(messageBlock?.content);
				message.results += tokens;
				if (typeof callId === 'string' && calls.has(callId)) {
					const entry = tools.get(calls.get(callId));
					if (entry !== undefined) entry.resultTokens += tokens;
				}
				continue;
			}
			if (event?.type === 'user/message' || event?.type === 'developer/message') {
				const tokens = estimateContentTokens(data.content);
				const source = data.source;
				// A human turn carries `source.kind: 'user'`; everything else was put
				// into the prompt by the harness — a reminder, a skill body, an agent
				// message — and is counted apart because the user did not type it.
				if (event.type === 'developer/message' || (source !== undefined && source?.kind !== 'user')) {
					if (source?.kind === 'skill-invocation') message.skill += tokens;
					else message.inject += tokens;
					if (tokens > 0) {
						const label = injectLabelOf(source, data.content);
						const entry = injectDetail.get(label.key) ?? { key: label.key, kind: label.kind, tokens: 0 };
						entry.tokens += tokens;
						injectDetail.set(label.key, entry);
					}
				} else message.user += tokens;
				continue;
			}
			if (event?.type !== 'assistant/message') continue;
			const split = splitAssistantTokens(data.message?.content);
			message.assistant += split.total;
			reasoningTokens += split.reasoning;
			answerTokens += split.answer;
			const usage = data.usage;
			if (usage === undefined || usage === null) continue;
			const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0;
			priced.push({
				t: time,
				model: model ?? 'unknown',
				hit: numberOrZero(usage.cacheReadTokens),
				miss: numberOrZero(usage.inputTokens) + numberOrZero(usage.cacheWriteTokens),
				out: numberOrZero(usage.outputTokens),
				peak: isPeak(time),
			});
		}
		// A Session continued from another one may hold its parent's whole
		// conversation and still owe nothing: it has no requests of its own yet.
		if (priced.length === 0) {
			if (inherited === 0) return null;
			return {
				requests: 0,
				prefix: { system: systemTokens, tools: toolsTokens, total: systemTokens + toolsTokens },
				messageSum: 0,
				promptTokens: 0,
				outputTokens: 0,
				categories: [],
				tools: [],
				toolsTotal: 0,
				groups: [],
				unusedTools: 0,
				unusedList: [],
				plugins: [],
				pluginsTotal: 0,
				inject: [],
				injectTotal: 0,
				totals: { cost: 0, costUsd: 0, costCny: 0 },
				inheritedEvents: inherited,
				estimated: true,
			};
		}
		/** Dollar amounts, because the split is a ratio and the bill is not. */
		let promptTokens = 0;
		let outputTokens = 0;
		let inputUsd = 0;
		let totalUsd = 0;
		let totalCost = 0;
		let totalCny = 0;
		for (const sample of priced) {
			const whole = costOfSample(sample.model, sample);
			const inputOnly = costOfSample(sample.model, { ...sample, out: 0 });
			promptTokens += sample.hit + sample.miss;
			outputTokens += sample.out;
			inputUsd += inputOnly.costUsd;
			totalUsd += whole.costUsd;
			totalCost += whole.cost;
			totalCny += whole.costCny;
		}
		if (totalUsd === 0) return null;
		const prefixTokens = Math.max(0, systemTokens + toolsTokens);
		const messageSum = message.user + message.inject + message.skill + message.assistant + message.results;
		const outputUsd = Math.max(0, totalUsd - inputUsd);
		/**
		 * Tokens the bill paid for, per category: the prefix rides in every prompt,
		 * the conversation is whatever is left of the prompt, and the two output
		 * categories are the tokens the model actually produced.
		 */
		const tokens = new Map(COMPOSITION_CATEGORIES.map((key) => [key, 0]));
		const prefixBilled = Math.min(promptTokens, prefixTokens * priced.length);
		if (prefixTokens > 0) {
			tokens.set('system', Math.round(prefixBilled * (systemTokens / prefixTokens)));
			tokens.set('tools', Math.round(prefixBilled * (toolsTokens / prefixTokens)));
		}
		const restTokens = Math.max(0, promptTokens - prefixBilled);
		for (const key of ['user', 'inject', 'skill', 'assistant', 'results']) {
			tokens.set(key, messageSum === 0 ? 0 : Math.round(restTokens * (message[key] / messageSum)));
		}
		// A turn that only thought and never answered still spent those tokens;
		// when the journal holds no text at all, the usage total is the fallback.
		const thoughtTokens = reasoningTokens + answerTokens;
		tokens.set('reasoning', thoughtTokens === 0 ? Math.round(outputTokens * 0.5) : Math.round(outputTokens * (reasoningTokens / thoughtTokens)));
		tokens.set('answer', thoughtTokens === 0 ? outputTokens - Math.round(outputTokens * 0.5) : Math.round(outputTokens * (answerTokens / thoughtTokens)));
		/** Fraction of the bill per category; input and output are split apart. */
		const fraction = new Map(COMPOSITION_CATEGORIES.map((key) => [key, 0]));
		const inputShare = totalUsd === 0 ? 0 : inputUsd / totalUsd;
		for (const key of ['system', 'tools', 'user', 'inject', 'skill', 'assistant', 'results']) {
			fraction.set(key, promptTokens === 0 ? 0 : inputShare * ((tokens.get(key) ?? 0) / promptTokens));
		}
		for (const key of ['reasoning', 'answer']) {
			fraction.set(key, outputTokens === 0 ? 0 : (1 - inputShare) * ((tokens.get(key) ?? 0) / outputTokens));
		}
		const categories = COMPOSITION_CATEGORIES.map((key) => ({
			key,
			tokens: tokens.get(key) ?? 0,
			share: fraction.get(key) ?? 0,
			cost: (fraction.get(key) ?? 0) * totalCost,
			costUsd: (fraction.get(key) ?? 0) * totalUsd,
			costCny: (fraction.get(key) ?? 0) * totalCny,
		})).filter((entry) => entry.tokens > 0 || entry.share > 0);
		/** A tool is paid for twice: the schema always rides along, its result once. */
		const usdPerToken = promptTokens === 0 ? 0 : inputUsd / promptTokens;
		const resultTokens = message.results;
		const resultsUsd = (fraction.get('results') ?? 0) * totalUsd;
		const toolRows = [...tools.values()]
			.filter((entry) => entry.tokens > 0 || entry.calls > 0 || entry.resultTokens > 0)
			.map((entry) => {
				const schemaUsd = entry.tokens * priced.length * usdPerToken;
				const carriedUsd = resultTokens === 0 ? 0 : (entry.resultTokens / resultTokens) * resultsUsd;
				const toolShare = totalUsd === 0 ? 0 : (schemaUsd + carriedUsd) / totalUsd;
				return {
					name: entry.name,
					plugin: entry.plugin,
					group: toolGroupOf(entry.name),
					tokens: entry.tokens,
					calls: entry.calls,
					resultTokens: entry.resultTokens,
					schemaUsd,
					unused: entry.calls === 0,
					share: toolShare,
					cost: toolShare * totalCost,
					costUsd: toolShare * totalUsd,
					costCny: toolShare * totalCny,
				};
			})
			.sort((left, right) => right.costUsd - left.costUsd);
		/** The tool bill regrouped by the plugin that ships each tool. */
		const pluginMap = new Map();
		for (const tool of toolRows) {
			const key = typeof tool.plugin === 'string' && tool.plugin !== '' ? tool.plugin : 'deepseek-harness';
			const entry = pluginMap.get(key) ?? { name: key, tools: 0, calls: 0, schemaTokens: 0, resultTokens: 0, cost: 0, costUsd: 0, costCny: 0 };
			entry.tools += 1;
			entry.calls += tool.calls;
			entry.schemaTokens += tool.tokens;
			entry.resultTokens += tool.resultTokens;
			entry.cost += tool.cost;
			entry.costUsd += tool.costUsd;
			entry.costCny += tool.costCny;
			pluginMap.set(key, entry);
		}
		const plugins = [...pluginMap.values()]
			.map((entry) => ({ ...entry, share: totalUsd === 0 ? 0 : entry.costUsd / totalUsd }))
			.sort((left, right) => right.costUsd - left.costUsd);
		/** The injected half, named: skill bodies and instruction files cost money too. */
		const injectFraction = fraction.get('inject') ?? 0;
		const injectRows = [...injectDetail.values()]
			.filter((entry) => entry.tokens > 0)
			.map((entry) => {
				const share = message.inject === 0 ? 0 : entry.tokens / message.inject;
				return {
					key: entry.key,
					kind: entry.kind,
					tokens: entry.tokens,
					share: injectFraction * share,
					cost: injectFraction * totalCost * share,
					costUsd: injectFraction * totalUsd * share,
					costCny: injectFraction * totalCny * share,
				};
			})
			.sort((left, right) => right.costUsd - left.costUsd);
		const payload = {
			requests: priced.length,
			prefix: { system: systemTokens, tools: toolsTokens, total: prefixTokens },
			messageSum,
			promptTokens,
			outputTokens,
			categories,
			tools: toolRows.slice(0, 14),
			toolsTotal: toolRows.length,
			groups: groupTools(toolRows, totalUsd),
			unusedTools: toolRows.filter((tool) => tool.unused === true).length,
			unusedList: toolRows.filter((tool) => tool.unused === true).slice(0, 8),
			plugins: plugins.slice(0, 8),
			pluginsTotal: plugins.length,
			inject: injectRows.slice(0, 8),
			injectTotal: injectRows.length,
			totals: { cost: totalCost, costUsd: totalUsd, costCny: totalCny },
			inheritedEvents: inherited,
			estimated: true,
		};
		compositionCache.set(stamp, payload);
		while (compositionCache.size > 12) compositionCache.delete(compositionCache.keys().next().value);
		return payload;
	}

	/**
	 * Add up several compositions into one, for a chat and its subagents.
	 * @param {ReadonlyArray<object>} list - the per-Session compositions.
	 * @returns {object|null} the branch composition, or null when there is none.
	 */
	function mergeCompositions(list) {
		const parts = (list ?? []).filter((part) => part !== null && part !== undefined);
		if (parts.length === 0) return null;
		const total = { cost: 0, costUsd: 0, costCny: 0 };
		let requests = 0;
		let promptTokens = 0;
		let outputTokens = 0;
		let systemMax = 0;
		let toolsMax = 0;
		const categoryMap = new Map();
		const toolMap = new Map();
		const pluginMap = new Map();
		const injectMap = new Map();
		for (const part of parts) {
			requests += part.requests;
			promptTokens += part.promptTokens;
			outputTokens += part.outputTokens;
			total.cost += part.totals.cost;
			total.costUsd += part.totals.costUsd;
			total.costCny += part.totals.costCny;
			systemMax = Math.max(systemMax, part.prefix.system);
			toolsMax = Math.max(toolsMax, part.prefix.tools);
			for (const category of part.categories) {
				const entry = categoryMap.get(category.key) ?? { key: category.key, tokens: 0, cost: 0, costUsd: 0, costCny: 0 };
				entry.tokens += category.tokens;
				entry.cost += category.cost;
				entry.costUsd += category.costUsd;
				entry.costCny += category.costCny;
				categoryMap.set(category.key, entry);
			}
			for (const tool of part.tools) {
				const entry = toolMap.get(tool.name) ?? {
					name: tool.name, plugin: tool.plugin, tokens: 0, calls: 0, resultTokens: 0,
					schemaUsd: 0, cost: 0, costUsd: 0, costCny: 0,
				};
				entry.tokens = Math.max(entry.tokens, tool.tokens);
				entry.calls += tool.calls;
				entry.resultTokens += tool.resultTokens;
				entry.schemaUsd += tool.schemaUsd ?? 0;
				entry.cost += tool.cost;
				entry.costUsd += tool.costUsd;
				entry.costCny += tool.costCny;
				toolMap.set(tool.name, entry);
			}
			for (const plugin of part.plugins ?? []) {
				const entry = pluginMap.get(plugin.name) ?? {
					name: plugin.name, tools: 0, calls: 0, schemaTokens: 0, resultTokens: 0,
					cost: 0, costUsd: 0, costCny: 0,
				};
				entry.tools = Math.max(entry.tools, plugin.tools);
				entry.calls += plugin.calls;
				entry.schemaTokens += plugin.schemaTokens;
				entry.resultTokens += plugin.resultTokens;
				entry.cost += plugin.cost;
				entry.costUsd += plugin.costUsd;
				entry.costCny += plugin.costCny;
				pluginMap.set(plugin.name, entry);
			}
			for (const source of part.inject ?? []) {
				const entry = injectMap.get(source.key) ?? { key: source.key, kind: source.kind, tokens: 0, cost: 0, costUsd: 0, costCny: 0 };
				entry.tokens += source.tokens;
				entry.cost += source.cost;
				entry.costUsd += source.costUsd;
				entry.costCny += source.costCny;
				injectMap.set(source.key, entry);
			}
		}
		const share = (entry) => ({ ...entry, share: total.costUsd === 0 ? 0 : entry.costUsd / total.costUsd });
		const tools = [...toolMap.values()].map((entry) => share({ ...entry, unused: entry.calls === 0 }))
			.sort((left, right) => right.costUsd - left.costUsd);
		const plugins = [...pluginMap.values()].map(share).sort((left, right) => right.costUsd - left.costUsd);
		const inject = [...injectMap.values()].map(share).sort((left, right) => right.costUsd - left.costUsd);
		return {
			requests,
			promptTokens,
			outputTokens,
			prefix: { system: systemMax, tools: toolsMax, total: systemMax + toolsMax },
			messageSum: 0,
			categories: COMPOSITION_CATEGORIES.map((key) => categoryMap.get(key)).filter(Boolean).map(share),
			tools: tools.slice(0, 14),
			toolsTotal: tools.length,
			groups: groupTools(tools, total.costUsd),
			unusedTools: tools.filter((tool) => tool.unused === true).length,
			unusedList: tools.filter((tool) => tool.unused === true).slice(0, 8),
			plugins: plugins.slice(0, 8),
			pluginsTotal: plugins.length,
			inject: inject.slice(0, 8),
			injectTotal: inject.length,
			totals: total,
			estimated: true,
			branch: true,
		};
	}

	/** How many journals a branch card may read before it stops being instant. */
	const BRANCH_READ_LIMIT = 8;

	/**
	 * The same composition, but for the whole branch under a chat.
	 *
	 * A chat row already sums its members' usage, so the branches are read from
	 * the same `counted` map the rollup uses, and the heaviest ones are picked
	 * first: reading every descendant journal would make the panel crawl.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the Session query service.
	 * @param {object} base - the priced row the history was opened for.
	 * @param {Map<string, object>} byId - priced rows by Session id.
	 * @param {Map<string, boolean>} counted - Session id to whether its usage adds.
	 * @returns {Promise<object|null>} the branch composition, or null when alone.
	 */
	async function branchCompositionOf(ctxOf, query, base, byId, counted) {
		const ids = [];
		for (const [entryId, count] of counted) if (count === true) ids.push(entryId);
		if (ids.length < 2) return null;
		const kept = ids
			.filter((entryId) => byId.has(entryId))
			.sort((left, right) => (byId.get(right).costUsd ?? 0) - (byId.get(left).costUsd ?? 0))
			.slice(0, BRANCH_READ_LIMIT);
		const parts = await Promise.all(kept.map(async (entryId) => {
			try {
				return await compositionOf(ctxOf, query, entryId, byId.get(entryId));
			} catch {
				return null;
			}
		}));
		const merged = mergeCompositions(parts);
		if (merged === null) return null;
		merged.sessions = ids.length;
		merged.read = kept.length;
		merged.truncated = ids.length > kept.length;
		return merged;
	}

	/**
	 * Budgets, cache hygiene, and warnings: the settings panel's live numbers.
	 * @param {any} ctxOf - the injected context.
	 * @param {any} query - the injected Session query service.
	 * @param {any} sessions - the injected live Session registry, when present.
	 * @returns {Promise<object>} spend, limits, projections, cache state, warnings.
	 */
	async function summaryPayload(ctxOf, query, sessions) {
		const collected = await collectShared(ctxOf, query, sessions);
		const rows = collected.rows.filter((row) => row.grouped !== true);
		const now = Date.now();
		const todayKey = dayOf(now);
		const monthKey = todayKey.slice(0, 7);
		const weekStart = now - 7 * 86400000;
		const daySpend = new Map();
		const titles = new Map(rows.map((row) => [row.id, row.title]));
		const todaySamples = [];
		const weekSamples = [];
		const todayBySession = new Map();
		const hourSpend = new Map();
		let todayUsd = 0;
		let monthUsd = 0;
		let requestsToday = 0;
		for (const row of rows) {
			for (const sample of row.samples ?? []) {
				const priced = costOfSample(sample.model, sample);
				const day = dayOf(priced.at);
				daySpend.set(day, (daySpend.get(day) ?? 0) + priced.costUsd);
				if (day === todayKey) {
					todayUsd += priced.costUsd;
					requestsToday += 1;
					todaySamples.push(sample);
					const hour = new Date(priced.at).getHours();
					hourSpend.set(hour, (hourSpend.get(hour) ?? 0) + priced.costUsd);
					todayBySession.set(row.id, (todayBySession.get(row.id) ?? 0) + priced.costUsd);
				}
				if (day.startsWith(monthKey)) monthUsd += priced.costUsd;
				if (priced.at >= weekStart) weekSamples.push(sample);
			}
		}
		const dayStart = new Date(now);
		dayStart.setHours(0, 0, 0, 0);
		const monthStart = new Date(now);
		monthStart.setDate(1);
		monthStart.setHours(0, 0, 0, 0);
		const nextMonth = new Date(monthStart);
		nextMonth.setMonth(nextMonth.getMonth() + 1);
		const todayProjected = projectSpend(todayUsd, now - dayStart.getTime(), 86400000);
		const monthProjected = projectSpend(monthUsd, now - monthStart.getTime(), nextMonth.getTime() - monthStart.getTime());
		const dailyHistory = [...daySpend.entries()]
			.filter(([day]) => day !== todayKey)
			.sort(([left], [right]) => left.localeCompare(right))
			.slice(-7)
			.map(([, spend]) => spend);
		const enabled = settings.enabled !== false;
		const warnings = enabled ? budgetWarnings({
			todayUsd,
			monthUsd,
			settings,
			dailyUsd: dailyHistory,
			todayProjected,
			monthProjected,
		}) : [];
		const cache = cacheAlerts(rows, now);
		if (enabled && settings.cache.track === true) warnings.push(...cache.alerts);
		if (settingsReset === true) {
			warnings.push({ code: 'settings-reset', severity: 1, text: `Настройки сброшены: ${settingsError || 'файл не читается'}` });
		}
		const today = cacheStatsOf(todaySamples);
		const week = cacheStatsOf(weekSamples);
		const expensiveHour = [...hourSpend.entries()].sort((left, right) => right[1] - left[1])[0];
		return {
			enabled,
			generatedAt: now,
			todayUsd: round6(todayUsd),
			monthUsd: round6(monthUsd),
			todayProjectedUsd: round6(todayProjected),
			monthProjectedUsd: round6(monthProjected),
			dailyBudgetUsd: settings.budget.dailyUsd,
			monthlyBudgetUsd: settings.budget.monthlyUsd,
			dailyPercent: settings.budget.dailyUsd > 0 ? (todayUsd / settings.budget.dailyUsd) * 100 : 0,
			monthlyPercent: settings.budget.monthlyUsd > 0 ? (monthUsd / settings.budget.monthlyUsd) * 100 : 0,
			warnAtPercent: settings.budget.warnAtPercent,
			softStop: settings.budget.softStop,
			requestsToday,
			cacheHitRate: today.hitRate,
			cacheHitRateWeek: week.hitRate,
			avgCachedPrefixTokens: week.cachedPrefix,
			requestsWeek: week.requests,
			cacheExpired: cache.expired,
			expensiveHour: expensiveHour === undefined ? null : { hour: expensiveHour[0], costUsd: round6(expensiveHour[1]) },
			topSessions: [...todayBySession.entries()]
				.sort((left, right) => right[1] - left[1])
				.slice(0, 3)
				.map(([id, spend]) => ({ id, title: titles.get(id) ?? null, costUsd: round6(spend) })),
			warnings,
			fxToday: effectiveFx(todayKey),
			cnyPerUsd: cnyPerUsdOf(todayKey),
			servedAt: Date.now(),
		};
	}

	/**
	 * The settings document plus what the panel needs to show its journal.
	 * @returns {Promise<object>} settings, defaults, file paths, journal tail.
	 */
	async function settingsPayload() {
		return {
			settings,
			defaults: defaultSettings(),
			reset: settingsReset,
			error: settingsError,
			files: economy,
			instruction: ECONOMY_INSTRUCTION,
			journalTail: await readJournalTail(economy.logPath, 6),
			servedAt: Date.now(),
		};
	}

	/**
	 * Validate and persist a partial settings patch, then regenerate the prompt.
	 * @param {any} body - `{ settings }` or the settings themselves.
	 * @returns {Promise<{ ok: boolean, settings?: object, errors?: Array<object> }>} the outcome.
	 */
	async function saveSettings(body) {
		const { settings: next, errors } = validateSettings(body?.settings ?? body, settings);
		if (errors.length > 0) return { ok: false, errors };
		await saveSettingsFile(economy.settingsPath, next);
		settings = next;
		settingsReset = false;
		settingsError = '';
		try {
			await rewritePrompt(economy, settings);
		} catch (error) {
			settingsError = String(error?.message ?? error);
		}
		return { ok: true, settings };
	}

	/**
	 * Render the provider patch for the configured max-token ceiling.
	 *
	 * It is text only: the profile file is never written, because a silent provider
	 * edit would change every future request without the user seeing it.
	 * @param {any} ctxOf - the injected context.
	 * @returns {Promise<object>} the diff, the snippet, and whether a target exists.
	 */
	async function patchPayload(ctxOf) {
		// The master switch also gates the patch: a disabled policy must not hand
		// out a config diff that changes every Session.
		if (settings.enabled === false) {
			return {
				available: false,
				target: null,
				ceiling: numberOrZero(settings.maxTokens.agent),
				diff: '',
				snippet: '',
				note: 'Настройки отключены: патч не генерируется.',
			};
		}
		const targets = [
			{ id: 'llm-deepseek-account', name: '@deepseek-ai/dsh-llm-deepseek-account', shape: 'account' },
			{ id: 'llm-deepseek', name: '@deepseek-ai/dsh-llm-deepseek-api-key', shape: 'account' },
			{ id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai', shape: 'pi-ai' },
		];
		const ceiling = numberOrZero(settings.maxTokens.agent);
		const editor = ctxOf.get('configEditor');
		if (editor === undefined || typeof editor.configuration !== 'function') {
			return {
				available: false,
				target: null,
				ceiling,
				diff: '',
				snippet: `config:\n    maxTokens: ${ceiling}\n`,
				note: 'config-editor недоступен: сниппет можно вставить вручную',
			};
		}
		let rows = [];
		try {
			rows = editor.configuration();
		} catch {
			rows = [];
		}
		for (const target of targets) {
			const found = rows.find((row) => {
				const id = String(row?.entry?.id ?? '');
				const name = String(row?.entry?.name ?? '');
				return id === target.id || id.endsWith(`:${target.id}`) || name === target.name;
			});
			if (found === undefined) continue;
			const current = mergeConfigLayers(found.inherited ?? {}, found.override ?? {});
			const proposed = structuredClone(current);
			if (target.shape === 'pi-ai') {
				const providers = proposed.providers ?? {};
				for (const key of Object.keys(providers)) {
					const provider = providers[key];
					if (provider === null || typeof provider !== 'object') continue;
					if (Array.isArray(provider.models)) {
						provider.models = provider.models.map((model) => (model !== null && typeof model === 'object'
							? { ...model, maxTokens: ceiling }
							: model));
					}
				}
				proposed.providers = providers;
			} else {
				proposed.maxTokens = ceiling;
				const overrides = { ...(proposed.modelOverrides ?? {}) };
				const known = Array.isArray(proposed.models)
					? proposed.models.map((model) => String(model?.id ?? '')).filter((id) => id !== '')
					: [];
				const keys = known.length > 0 ? known : Object.keys(overrides);
				for (const id of keys) overrides[id] = { ...(overrides[id] ?? {}), maxTokens: ceiling };
				if (keys.length > 0) proposed.modelOverrides = overrides;
			}
			const built = buildProviderPatch({
				entryId: String(found.entry?.id ?? target.id),
				entryName: String(found.entry?.name ?? target.name),
				current,
				proposed,
				path: 'cordis.patch.yml',
			});
			return {
				available: true,
				target: { id: target.id, name: target.name, entryId: String(found.entry?.id ?? '') },
				ceiling,
				currentMaxTokens: typeof current.maxTokens === 'number' ? current.maxTokens : null,
				diff: built.diff,
				snippet: built.snippet,
				note: 'Файл профиля не меняется: скопируйте diff в cordis.patch.yml и перезапустите DSH.',
			};
		}
		return {
			available: false,
			target: null,
			ceiling,
			diff: '',
			snippet: `config:\n    maxTokens: ${ceiling}\n`,
			note: 'Запись провайдера не найдена в живом конфиге',
		};
	}

	/**
	 * The model one Session is currently routed to, read from its own log.
	 *
	 * `requestContext()` and `requestHeader()` are synchronous reads of the last
	 * committed epoch, which is the route the next assistant message belongs to —
	 * no projection and no extra I/O needed.
	 * @param {any} session - the live Session.
	 * @returns {string | null} `provider/model`, or null when the log names none.
	 */
	function sessionModelOf(session) {
		try {
			const context = session?.requestContext?.();
			if (context !== null && context !== undefined) {
				const model = modelOfEvent({ type: 'model/selection', data: context });
				if (model !== null) return model;
			}
			const header = session?.requestHeader?.();
			if (header?.config !== undefined && header.config !== null) {
				return modelOfEvent({ type: 'request/header', data: { header } });
			}
		} catch {
			// A Session mid-restore may not expose a header yet; the next request names it.
		}
		return null;
	}

	// The journal is written here, at commit time, so it records every request
	// even when no panel is open. It never blocks: appends are queued.
	ctx.on('session/event', (session, event) => {
		// Any traffic changes what a fold would say, so the shared fold is retaken.
		fold.stale = true;
		if (event.type === 'model/selection' || event.type === 'request/header') {
			const next = modelOfEvent(event);
			if (next !== null) journalModel.set(session.id, next);
			return;
		}
		if (event.type !== 'assistant/message') return;
		const usage = event.data?.usage;
		if (usage === undefined || usage === null) return;
		const key = `${session.id}:${numberOrZero(event.data?.turn)}:${numberOrZero(event.data?.step)}`;
		if (journalSeen.has(key)) return;
		if (journalSeen.size > 50000) journalSeen.clear();
		journalSeen.add(key);
		const hit = numberOrZero(usage.cacheReadTokens);
		const miss = numberOrZero(usage.inputTokens) + numberOrZero(usage.cacheWriteTokens);
		const out = numberOrZero(usage.outputTokens);
		if (hit + miss + out === 0) return;
		// A Session that started before this plugin was loaded has no tracked
		// selection here, but its own request context still names the model.
		const model = journalModel.get(session.id) ?? sessionModelOf(session) ?? 'unknown';
		const time = typeof event.time === 'number' && event.time > 0 ? event.time : Date.now();
		const priced = costOfSample(model, { t: time, hit, miss, out, peak: isPeak(time) });
		enqueueJournal({
			at: formatStamp(time),
			session: session.id,
			model,
			hit,
			miss,
			out,
			usd: priced.costUsd,
			task: 'chat',
			note: hit === 0 && miss >= numberOrZero(settings.cache.minInputTokens) ? 'hit=0' : '',
		});
	});

	ctx.effect(() => () => {
		// Persist whatever the cache holds when the plugin is unloaded.
		if (cacheWriting === null && cache.size > 0) void flushSessionCache();
	}, 'dsh-expenses: storage flush');

	ctx.inject(['sessionQuery', 'webServer'], (child) => {
		const query = child.sessionQuery;
		const sessions = child.get('sessions');

		/**
		 * Route one request by path and method.
		 * @param {import('node:http').IncomingMessage} request - incoming request.
		 * @param {import('node:http').ServerResponse} response - response to write.
		 * @param {string} origin - this deployment's own origin.
		 * @returns {Promise<void>} fulfillment after the answer.
		 */
		async function route(request, response, origin) {
			await ready;
			const path = new URL(request.url ?? '/', 'http://dsh.invalid').pathname;
			const write = request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH';
			if (write && !sameOrigin(request, origin)) {
				sendJson(response, 403, { error: 'untrusted origin' });
				return;
			}
			if (path === API_PATH && request.method === 'GET') {
				sendJson(response, 200, await usagePayload(child, query, sessions));
				return;
			}
			if (path === TARIFF_PATH && write) {
				const body = await readJsonBody(request);
				sendJson(response, 200, { saved: true, tariff: await saveTariff(body) });
				return;
			}
			if (path === SESSION_PATH && request.method === 'GET') {
				const id = new URL(request.url ?? '/', 'http://dsh.invalid').searchParams.get('id') ?? '';
				sendJson(response, 200, await sessionPayload(child, query, sessions, id));
				return;
			}
			if (path === FX_PATH && write) {
				const body = await readJsonBody(request);
				sendJson(response, 200, { saved: true, fxManual: await saveFxRate(body) });
				return;
			}
			if (path === STATS_PATH && request.method === 'GET') {
				sendJson(response, 200, await statsPayload(child, query, sessions));
				return;
			}
			if (path === HISTORY_PATH && request.method === 'GET') {
				const id = new URL(request.url ?? '/', 'http://dsh.invalid').searchParams.get('id') ?? '';
				sendJson(response, 200, await historyPayload(child, query, sessions, id));
				return;
			}
			if (path === TURNS_PATH && request.method === 'GET') {
				const id = new URL(request.url ?? '/', 'http://dsh.invalid').searchParams.get('id') ?? '';
				sendJson(response, 200, await turnsPayload(query, id));
				return;
			}
			if (path === SUMMARY_PATH && request.method === 'GET') {
				sendJson(response, 200, await summaryPayload(child, query, sessions));
				return;
			}
			if (path === PATCH_PATH && request.method === 'GET') {
				sendJson(response, 200, await patchPayload(child));
				return;
			}
			if (path === ACCOUNTS_PATH && request.method === 'GET') {
				sendJson(response, 200, await accountsPayload(child, await collectShared(child, query, sessions)));
				return;
			}
			if (path === GO_USAGE_PATH && request.method === 'GET') {
				const refresh = new URL(request.url ?? '/', 'http://dsh.invalid').searchParams.get('refresh') === '1';
				sendJson(response, 200, await goUsagePayload(await collectShared(child, query, sessions), refresh));
				return;
			}
			if (path === ACCOUNTS_DEAL_PATH && request.method === 'POST') {
				const outcome = await actualizeAccounts(child, query, sessions);
				if (outcome.ok !== true) {
					sendJson(response, 400, { error: 'invalid accounts', errors: outcome.errors ?? [] });
					return;
				}
				sendJson(response, 200, outcome);
				return;
			}
			if (path === ACCOUNTS_PATH && write) {
				const body = await readJsonBody(request);
				const outcome = await saveAccounts(body);
				if (outcome.ok !== true) {
					sendJson(response, 400, { error: 'invalid accounts', errors: outcome.errors });
					return;
				}
				sendJson(response, 200, { saved: true, ...(await accountsPayload(child)) });
				return;
			}
			if (path === SETTINGS_PATH && request.method === 'GET') {
				sendJson(response, 200, await settingsPayload());
				return;
			}
			if (path === SETTINGS_PATH && write) {
				const body = await readJsonBody(request);
				const outcome = await saveSettings(body);
				if (outcome.ok !== true) {
					sendJson(response, 400, { error: 'invalid settings', errors: outcome.errors });
					return;
				}
				sendJson(response, 200, { saved: true, settings: outcome.settings, ...(await settingsPayload()) });
				return;
			}
			if (path === JOURNAL_PATH && request.method === 'POST') {
				const body = await readJsonBody(request);
				const entry = {
					at: typeof body?.at === 'string' ? body.at : formatStamp(Date.now()),
					session: typeof body?.sessionId === 'string' ? body.sessionId : 'external',
					model: typeof body?.model === 'string' ? body.model : 'unknown',
					hit: numberOrZero(body?.hit),
					miss: numberOrZero(body?.miss),
					out: numberOrZero(body?.out),
					usd: numberOrZero(body?.usd),
					task: typeof body?.task === 'string' && body.task !== '' ? body.task : 'chat',
					note: typeof body?.note === 'string' ? body.note : '',
				};
				enqueueJournal(entry);
				sendJson(response, 200, { queued: true });
				return;
			}
			if (path === META_PATH && write) {
				const body = await readJsonBody(request);
				sendJson(response, 200, { saved: true, meta: await saveMeta(body) });
				return;
			}
			if (path === REFRESH_PATH && write) {
				const body = await readJsonBody(request);
				// Re-reading the whole ledger takes a while; keep the answer alive.
				response.setTimeout?.(120000);
				const report = await refreshPrices(body?.force === true);
				sendJson(response, 200, { ...report, tariff: { ...tariff, refreshedAt } });
				return;
			}
			response.writeHead(405, { allow: 'GET, POST' });
			response.end();
		}

		child.effect(() => {
			const origin = child.webServer.getOrigin();
			return child.webServer.register({
				kind: 'prefix',
				path: '/dsh-expenses/api',
				handler: async (request, response) => {
					try {
						await route(request, response, origin);
					} catch (error) {
						sendJson(response, 500, { error: error instanceof Error ? error.message : String(error) });
					}
				},
			});
		}, 'dsh-expenses: usage and tariff routes');
	});
}
