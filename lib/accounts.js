/**
 * Accounts: which operator a model's tokens are billed to, and what was paid
 * for them in advance.
 *
 * A DSH Session records its model as `provider/model`, and the provider prefix
 * is exactly the operator that took the money: `deepseek-account/...` is the
 * official DeepSeek account, `apimira/...` is the ApiMira key, `opencode/...`
 * would be OpenCode. So an account is keyed by that prefix and needs no list of
 * model patterns.
 *
 * Two purses are kept apart on purpose. A subscription (OpenCode Go, Go Plus)
 * buys a usage allowance and is billed monthly; separately bought tokens are a
 * finite prepaid balance. Mixing them would report a top-up as profit, so each
 * top-up entry carries its own `kind` and the summary keeps them separate.
 *
 * A limit is one shared amount per account, not one per model: spending on any
 * model draws the same pool down. That is how OpenCode's per-model table works —
 * the model rows are an equivalent of one total, not independent caps.
 * @module dsh-expenses/accounts
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Document version written to `accounts.json`. */
export const ACCOUNTS_VERSION = 1;
/** Kinds of money coming in. */
export const TOP_UP_KINDS = ['tokens', 'subscription'];
/** Kinds of spending limit. */
export const LIMIT_KINDS = ['once', 'monthly'];

/** An account id is the provider prefix of a model id. */
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/iu;
/** `YYYY-MM-DD`. */
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
/** The largest amount a single entry may carry. */
const MAX_AMOUNT = 1e9;

/**
 * An empty accounts document.
 * @returns {{ version: number, accounts: Record<string, object> }} the document.
 */
export function defaultAccounts() {
	return { version: ACCOUNTS_VERSION, accounts: {} };
}

/**
 * Where the accounts document lives, next to the tariff and the settings.
 * @param {string} storageDir - this plugin's storage directory.
 * @returns {string} absolute path.
 */
export function accountsPathOf(storageDir) {
	return join(storageDir, 'accounts.json');
}

/**
 * The provider prefix of a model id, which is the account that paid for it.
 * @param {unknown} model - `provider/model`, or a bare model id.
 * @returns {string} the provider, or `''` when the id has no prefix.
 */
export function accountIdOf(model) {
	const text = String(model ?? '');
	const slash = text.indexOf('/');
	return slash === -1 ? '' : text.slice(0, slash);
}

/**
 * A model id without its provider prefix.
 * @param {unknown} model - `provider/model`.
 * @returns {string} the bare model id.
 */
export function bareModelOf(model) {
	const text = String(model ?? '');
	const slash = text.indexOf('/');
	return slash === -1 ? text : text.slice(slash + 1);
}

/**
 * A blank account.
 * @param {string} id - provider prefix.
 * @param {string} [title] - what the panel shows.
 * @returns {object} the account.
 */
export function emptyAccount(id, title) {
	return {
		id,
		title: typeof title === 'string' && title.trim() !== '' ? title.trim() : id,
		note: '',
		plan: { name: '', usdPerMonth: 0, renewDay: 0 },
		topUps: [],
		limits: [],
		rates: {},
		deal: { free: false, multiplier: 0, models: {} },
	};
}

/**
 * A finite, non-negative number, or zero.
 * @param {unknown} value - candidate.
 * @returns {number} the number.
 */
function numberOr0(value) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Round to two decimals for money that a person reads.
 * @param {number} value - amount.
 * @returns {number} rounded amount.
 */
function round2(value) {
	return Math.round(value * 100) / 100;
}

/**
 * Round to six decimals for money that is then compared.
 * @param {number} value - amount.
 * @returns {number} rounded amount.
 */
function round6(value) {
	return Math.round(value * 1e6) / 1e6;
}

/**
 * Whether a value is a non-negative number in range.
 * @param {unknown} value - candidate.
 * @param {number} min - lower bound.
 * @param {number} max - upper bound.
 * @returns {boolean} true when acceptable.
 */
function inRange(value, min, max) {
	return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Normalize one top-up entry.
 * @param {unknown} raw - candidate from the file or the browser.
 * @param {number} index - position, for the error message.
 * @param {string} account - account id, for the error message.
 * @param {Array<object>} errors - collected problems.
 * @returns {object | null} the entry, or null when it cannot be trusted.
 */
function topUpOf(raw, index, account, errors) {
	const field = `topUps.${index}`;
	if (raw === null || typeof raw !== 'object') {
		errors.push({ account, field, message: 'expected an object' });
		return null;
	}
	if (!DAY_PATTERN.test(String(raw.at ?? ''))) {
		errors.push({ account, field: `${field}.at`, message: 'expected YYYY-MM-DD' });
		return null;
	}
	if (!inRange(raw.usd, 0, MAX_AMOUNT)) {
		errors.push({ account, field: `${field}.usd`, message: 'expected a number' });
		return null;
	}
	if (raw.rub !== undefined && !inRange(raw.rub, 0, MAX_AMOUNT * 1000)) {
		errors.push({ account, field: `${field}.rub`, message: 'expected a number' });
		return null;
	}
	const kind = raw.kind === undefined ? 'tokens' : String(raw.kind);
	if (!TOP_UP_KINDS.includes(kind)) {
		errors.push({ account, field: `${field}.kind`, message: `expected ${TOP_UP_KINDS.join(' or ')}` });
		return null;
	}
	return {
		id: typeof raw.id === 'string' && raw.id !== '' ? raw.id : `${raw.at}-${index}`,
		at: String(raw.at),
		usd: round2(numberOr0(raw.usd)),
		rub: round2(numberOr0(raw.rub)),
		kind,
		note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : '',
	};
}

/**
 * Normalize one limit entry.
 * @param {unknown} raw - candidate.
 * @param {number} index - position, for the error message.
 * @param {string} account - account id, for the error message.
 * @param {Array<object>} errors - collected problems.
 * @returns {object | null} the entry, or null when it cannot be trusted.
 */
function limitOf(raw, index, account, errors) {
	const field = `limits.${index}`;
	if (raw === null || typeof raw !== 'object') {
		errors.push({ account, field, message: 'expected an object' });
		return null;
	}
	if (!inRange(raw.usd, 0, MAX_AMOUNT)) {
		errors.push({ account, field: `${field}.usd`, message: 'expected a number' });
		return null;
	}
	const kind = raw.kind === undefined ? 'once' : String(raw.kind);
	if (!LIMIT_KINDS.includes(kind)) {
		errors.push({ account, field: `${field}.kind`, message: `expected ${LIMIT_KINDS.join(' or ')}` });
		return null;
	}
	return {
		id: typeof raw.id === 'string' && raw.id !== '' ? raw.id : `limit-${index}`,
		usd: round2(numberOr0(raw.usd)),
		kind,
		note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : '',
	};
}

/**
 * Normalize one manual rate entry: USD per million, for one model of one account.
 * @param {unknown} raw - candidate.
 * @param {string} model - bare model id.
 * @param {string} account - account id.
 * @param {Array<object>} errors - collected problems.
 * @returns {object | null} the rate, or null when it cannot be trusted.
 */
function rateOf(raw, model, account, errors) {
	if (raw === null || typeof raw !== 'object') {
		errors.push({ account, field: `rates.${model}`, message: 'expected an object' });
		return null;
	}
	const rates = {};
	for (const key of ['hit', 'in', 'out']) {
		const value = raw[key];
		if (value === undefined) continue;
		if (!inRange(value, 0, 1e6)) {
			errors.push({ account, field: `rates.${model}.${key}`, message: 'expected a number' });
			return null;
		}
		rates[key] = value;
	}
	if (rates.in === undefined || rates.out === undefined) {
		errors.push({ account, field: `rates.${model}`, message: 'expected in and out' });
		return null;
	}
	// A cache read is usually a fraction of the prompt price; charging the full
	// prompt price when the user did not say otherwise never understates a bill.
	if (rates.hit === undefined) rates.hit = rates.in;
	// A per-model deal: a subscription may buy ten times the list price on one
	// model and five on another, so the multiplier belongs beside the price.
	if (raw.mult !== undefined) {
		if (inRange(raw.mult, 0, 1000)) rates.mult = raw.mult;
		else errors.push({ account, field: `rates.${model}.mult`, message: 'expected 0…1000' });
	}
	// The plan's own allowance: how many list-priced dollars the subscription
	// buys on this model per month. It is the vendor's published number, so it
	// turns the fee into a per-model multiplier without hand arithmetic.
	if (raw.allowance !== undefined) {
		if (inRange(raw.allowance, 0, 1e9)) rates.allowance = raw.allowance;
		else errors.push({ account, field: `rates.${model}.allowance`, message: 'expected 0…1e9' });
	}
	// A model inside a paid subscription can still be free: the plan charges for
	// the seat, not for that model's tokens, so its list price never reaches a bill.
	if (raw.free !== undefined) {
		if (typeof raw.free === 'boolean') rates.free = raw.free;
		else errors.push({ account, field: `rates.${model}.free`, message: 'expected a boolean' });
	}
	return rates;
}

/**
 * Normalize one account.
 * @param {string} id - provider prefix.
 * @param {unknown} raw - candidate.
 * @param {Array<object>} errors - collected problems.
 * @returns {object | null} the account, or null when nothing usable was left.
 */
function accountOf(id, raw, errors) {
	if (raw === null || typeof raw !== 'object') {
		errors.push({ account: id, field: '', message: 'expected an object' });
		return null;
	}
	const account = emptyAccount(id, raw.title);
	if (typeof raw.note === 'string') account.note = raw.note.slice(0, 200);
	const plan = raw.plan;
	if (plan !== undefined && plan !== null) {
		if (typeof plan !== 'object') {
			errors.push({ account: id, field: 'plan', message: 'expected an object' });
		} else {
			if (typeof plan.name === 'string') account.plan.name = plan.name.slice(0, 80);
			if (plan.usdPerMonth !== undefined) {
				if (inRange(plan.usdPerMonth, 0, MAX_AMOUNT)) account.plan.usdPerMonth = round2(plan.usdPerMonth);
				else errors.push({ account: id, field: 'plan.usdPerMonth', message: 'expected a number' });
			}
			if (plan.renewDay !== undefined) {
				if (inRange(plan.renewDay, 0, 31) && Number.isInteger(plan.renewDay)) account.plan.renewDay = plan.renewDay;
				else errors.push({ account: id, field: 'plan.renewDay', message: 'expected 0…31' });
			}
		}
	}
	if (raw.topUps !== undefined) {
		if (!Array.isArray(raw.topUps) || raw.topUps.length > 200) {
			errors.push({ account: id, field: 'topUps', message: 'expected an array of at most 200 entries' });
		} else {
			for (const [index, entry] of raw.topUps.entries()) {
				const normalized = topUpOf(entry, index, id, errors);
				if (normalized !== null) account.topUps.push(normalized);
			}
		}
	}
	if (raw.limits !== undefined) {
		if (!Array.isArray(raw.limits) || raw.limits.length > 20) {
			errors.push({ account: id, field: 'limits', message: 'expected an array of at most 20 entries' });
		} else {
			for (const [index, entry] of raw.limits.entries()) {
				const normalized = limitOf(entry, index, id, errors);
				if (normalized !== null) account.limits.push(normalized);
			}
		}
	}
	if (raw.rates !== undefined) {
		if (raw.rates === null || typeof raw.rates !== 'object' || Array.isArray(raw.rates)) {
			errors.push({ account: id, field: 'rates', message: 'expected an object' });
		} else {
			for (const [model, entry] of Object.entries(raw.rates)) {
				const normalized = rateOf(entry, model, id, errors);
				if (normalized !== null) account.rates[model] = normalized;
			}
		}
	}
	if (raw.deal !== undefined && raw.deal !== null) {
		if (typeof raw.deal !== 'object' || Array.isArray(raw.deal)) {
			errors.push({ account: id, field: 'deal', message: 'expected an object' });
		} else {
			if (raw.deal.free !== undefined) {
				if (typeof raw.deal.free === 'boolean') account.deal.free = raw.deal.free;
				else errors.push({ account: id, field: 'deal.free', message: 'expected a boolean' });
			}
			if (raw.deal.multiplier !== undefined) {
				if (inRange(raw.deal.multiplier, 0, 1000)) account.deal.multiplier = round2(raw.deal.multiplier);
				else errors.push({ account: id, field: 'deal.multiplier', message: 'expected 0…1000' });
			}
			// The plan's published allowance per model, in list-priced dollars per
			// month: the vendor states it per model, and it is exact where a single
			// account-wide multiplier would be a guess.
			if (raw.deal.models !== undefined) {
				if (typeof raw.deal.models !== 'object' || raw.deal.models === null || Array.isArray(raw.deal.models)) {
					errors.push({ account: id, field: 'deal.models', message: 'expected an object' });
				} else {
					for (const [model, value] of Object.entries(raw.deal.models)) {
						if (inRange(value, 0, 1e9)) account.deal.models[model] = value;
						else errors.push({ account: id, field: `deal.models.${model}`, message: 'expected 0…1e9' });
					}
				}
			}
		}
	}
	return account;
}

/**
 * Validate an accounts document.
 *
 * A bad entry is dropped rather than rejecting the whole file: a panel that
 * refuses to open because one top-up carries a stray key is worse than a
 * summary that is one entry short and says so.
 * @param {unknown} input - parsed document or browser patch.
 * @returns {{ accounts: Record<string, object>, errors: Array<{account: string, field: string, message: string}> }} the accepted accounts.
 */
export function normalizeAccounts(input) {
	const accounts = {};
	const errors = [];
	if (input === undefined || input === null) return { accounts, errors };
	if (typeof input !== 'object' || Array.isArray(input)) {
		errors.push({ account: '', field: '', message: 'expected an object' });
		return { accounts, errors };
	}
	const source = input.accounts;
	if (source === undefined) return { accounts, errors };
	if (source === null || typeof source !== 'object' || Array.isArray(source)) {
		errors.push({ account: '', field: 'accounts', message: 'expected an object' });
		return { accounts, errors };
	}
	for (const [rawId, raw] of Object.entries(source)) {
		const id = String(rawId).trim();
		if (!ID_PATTERN.test(id)) {
			errors.push({ account: id, field: '', message: 'an account id is the provider prefix of a model id' });
			continue;
		}
		const account = accountOf(id, raw, errors);
		if (account !== null) accounts[id] = account;
	}
	return { accounts, errors };
}

/**
 * Read `accounts.json`.
 *
 * A missing file is normal — no account has been described yet, and every model
 * still prices from the tariff alone.
 * @param {string} file - absolute path.
 * @returns {Promise<{ document: { version: number, accounts: Record<string, object> }, reset: boolean, error?: string }>} the document in force.
 */
export async function loadAccountsFile(file) {
	try {
		const parsed = JSON.parse(await readFile(file, 'utf8'));
		const { accounts, errors } = normalizeAccounts(parsed);
		if (errors.length > 0) {
			return { document: { version: ACCOUNTS_VERSION, accounts }, reset: true, error: `${errors[0].field || errors[0].account}: ${errors[0].message}` };
		}
		return { document: { version: ACCOUNTS_VERSION, accounts }, reset: false };
	} catch (error) {
		const missing = error?.code === 'ENOENT';
		return {
			document: defaultAccounts(),
			reset: missing !== true,
			error: missing === true ? undefined : String(error?.message ?? error),
		};
	}
}

/**
 * Write `accounts.json` atomically.
 * @param {string} file - absolute path.
 * @param {{ version: number, accounts: Record<string, object> }} document - validated document.
 * @returns {Promise<void>} fulfillment after the rename.
 */
export async function saveAccountsFile(file, document) {
	await mkdir(dirname(file), { recursive: true });
	const temp = join(dirname(file), `.accounts.${process.pid}.${Date.now()}.tmp`);
	await writeFile(temp, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
	await rename(temp, file);
}

/**
 * What was prepaid for one account, split by purse.
 *
 * The rouble-per-dollar rate is the weighted average of the entries that carry
 * both amounts — that is what "10 dollars counted as 1000 roubles" means as a
 * rate, and a later top-up at another price moves the average instead of
 * rewriting what was already paid.
 * @param {object} account - a normalized account.
 * @returns {{ rateRub: number, tokens: { usd: number, rub: number }, subscription: { usd: number, rub: number, monthlyUsd: number } }} the purses.
 */
export function purseOf(account) {
	let tokensUsd = 0;
	let tokensRub = 0;
	let subscriptionUsd = 0;
	let subscriptionRub = 0;
	let rubSum = 0;
	let usdSum = 0;
	for (const entry of account?.topUps ?? []) {
		const usd = numberOr0(entry.usd);
		const rub = numberOr0(entry.rub);
		if (usd <= 0) continue;
		if (rub > 0) {
			rubSum += rub;
			usdSum += usd;
		}
		if (entry.kind === 'subscription') {
			subscriptionUsd += usd;
			subscriptionRub += rub;
		} else {
			tokensUsd += usd;
			tokensRub += rub;
		}
	}
	return {
		rateRub: usdSum > 0 && rubSum > 0 ? Math.round((rubSum / usdSum) * 10000) / 10000 : 0,
		tokens: { usd: round2(tokensUsd), rub: round2(tokensRub) },
		subscription: {
			usd: round2(subscriptionUsd),
			rub: round2(subscriptionRub),
			monthlyUsd: round2(numberOr0(account?.plan?.usdPerMonth)),
		},
	};
}

/**
 * Turn one account plus its measured spending into what the panel shows.
 *
 * Spending is measured in dollars because that is what every provider charges;
 * the rouble figure is derived with the account's own purchase rate when it has
 * one, and with the market figure the caller passes otherwise. A negative
 * remainder is left negative on purpose: an account that is overdrawn must look
 * overdrawn, not empty.
 * @param {object} account - a normalized account.
 * @param {{ usd: number, rub: number, monthUsd?: number, models?: Array<object> }} spend - measured spending.
 * @returns {object} the account summary.
 */
export function summarizeAccount(account, spend) {
	const purse = purseOf(account);
	const spentUsd = numberOr0(spend?.usd);
	const spentMonthUsd = numberOr0(spend?.monthUsd);
	const spentRub = purse.rateRub > 0 ? spentUsd * purse.rateRub : numberOr0(spend?.rub);
	// The subscription is the money that actually left the wallet. Its list-priced
	// value is what the tokens would have cost at API prices, so the difference is
	// what the plan saved — and the ratio is the multiplier a person can read.
	const fee = purse.subscription.monthlyUsd || purse.subscription.usd;
	const deal = dealFor(account);
	const realUsd = deal.free
		? 0
		: deal.multiplier > 1
			? Math.round((spentUsd / deal.multiplier) * 1e6) / 1e6
			: fee > 0 ? Math.round(Math.min(spentUsd, fee) * 1e6) / 1e6 : spentUsd;
	const limits = (account?.limits ?? []).map((limit) => {
		const used = limit.kind === 'monthly' ? spentMonthUsd : spentUsd;
		return {
			id: limit.id,
			usd: limit.usd,
			kind: limit.kind,
			note: limit.note,
			usedUsd: round6(used),
			remainingUsd: round6(limit.usd - used),
			share: limit.usd > 0 ? Math.min(1, used / limit.usd) : 0,
		};
	});
	return {
		id: account?.id ?? '',
		title: account?.title ?? account?.id ?? '',
		note: account?.note ?? '',
		plan: { ...(account?.plan ?? { name: '', usdPerMonth: 0, renewDay: 0 }) },
		rateRub: purse.rateRub,
		tokens: {
			depositedUsd: purse.tokens.usd,
			depositedRub: purse.tokens.rub,
			remainingUsd: round6(purse.tokens.usd - spentUsd),
			remainingRub: round6(purse.tokens.rub - spentRub),
			overdrawn: purse.tokens.usd > 0 && spentUsd > purse.tokens.usd,
		},
		subscription: {
			depositedUsd: purse.subscription.usd,
			depositedRub: purse.subscription.rub,
			monthlyUsd: purse.subscription.monthlyUsd || purse.subscription.usd,
			renewDay: numberOr0(account?.plan?.renewDay),
		},
		spentUsd: round6(spentUsd),
		spentRub: round6(spentRub),
		spentMonthUsd: round6(spentMonthUsd),
		limits,
		models: Array.isArray(spend?.models) ? spend.models : [],
		rates: account?.rates ?? {},
		deal: {
			free: account?.deal?.free === true,
			multiplier: numberOr0(account?.deal?.multiplier),
			effective: deal.multiplier,
			source: deal.source,
			realUsd: round6(realUsd),
			realRub: round6(purse.rateRub > 0 ? realUsd * purse.rateRub : realUsd),
			savedUsd: round6(Math.max(0, spentUsd - realUsd)),
			savedRub: round6(Math.max(0, (purse.rateRub > 0 ? spentUsd * purse.rateRub : spentUsd) - (purse.rateRub > 0 ? realUsd * purse.rateRub : realUsd))),
			// Per-model published allowances, so the card can state each plan's
			// own value instead of one account-wide average.
			models: { ...(account?.deal?.models ?? {}) },
			feeUsd: fee,
		},
	};
}

/**
 * The deal one account (or one of its models) carries.
 *
 * A subscription does not sell tokens at a price per million; it sells a larger
 * allowance than its fee would buy at list prices. `multiplier` says how many
 * dollars of list-priced usage one dollar of the fee buys, so the money that
 * actually left the wallet is `listUsd / multiplier`. A free model never leaves
 * the wallet at all, whichever multiplier the account states.
 * @param {object | undefined} account - a normalized account.
 * @param {string} [model] - full model id, to pick a per-model override.
 * @returns {{ multiplier: number, free: boolean, source: 'model' | 'account' | 'none' }} the deal.
 */
export function dealFor(account, model) {
	if (account === undefined || account === null) return { multiplier: 1, free: false, source: 'none' };
	if (typeof model === 'string' && model !== '') {
		const entry = account.rates?.[model] ?? account.rates?.[bareModelOf(model)];
		if (entry?.free === true) return { multiplier: 0, free: true, source: 'model' };
		// Published allowance beats a typed multiplier: it is the vendor's own
		// number, so the multiplier follows the plan instead of a guess.
		const allowance = numberOr0(entry?.allowance);
		const fee = numberOr0(account.plan?.usdPerMonth);
		if (allowance > 0 && fee > 0) {
			return { multiplier: Math.round((allowance / fee) * 100) / 100, free: false, source: 'allowance' };
		}
		const mult = numberOr0(entry?.mult);
		if (mult > 0) return { multiplier: mult, free: account.deal?.free === true, source: 'model' };
	}
	if (typeof model === 'string' && model !== '') {
		const published = account.deal?.models?.[model] ?? account.deal?.models?.[bareModelOf(model)];
		const allowance = numberOr0(published);
		const fee = numberOr0(account.plan?.usdPerMonth);
		if (allowance > 0 && fee > 0) {
			return { multiplier: Math.round((allowance / fee) * 100) / 100, free: false, source: 'allowance' };
		}
	}
	if (account.deal?.free === true) return { multiplier: 0, free: true, source: 'account' };
	const mult = numberOr0(account.deal?.multiplier);
	if (mult > 0) return { multiplier: mult, free: false, source: 'account' };
	return { multiplier: 1, free: false, source: 'none' };
}

/**
 * The manual rate one account declares for one model, if any.
 * @param {object | undefined} account - a normalized account.
 * @param {string} model - full model id, `provider/model`.
 * @returns {{ rates: { hit: number, miss: number, out: number }, source: string } | null} the rates, or null.
 */
export function accountRatesFor(account, model) {
	if (account === undefined || account === null) return null;
	const rates = account.rates ?? {};
	const candidates = [model, bareModelOf(model)];
	for (const key of candidates) {
		const entry = rates[key];
		if (entry === undefined) continue;
		return {
			rates: { hit: numberOr0(entry.hit ?? entry.in), miss: numberOr0(entry.in), out: numberOr0(entry.out) },
			source: 'account',
		};
	}
	return null;
}
