/**
 * Copies of the shared data Worker's data, and putting back what is missing (the Dec 22 app
 * review, point 8). Every night (`triggers` in wrangler.data.jsonc) each account, the Workshop,
 * the reports and the game history are copied to R2, and copies are kept 30 days. They cover a
 * bad release and an accidental delete; docs/server-copies.md says how to use them, and what
 * they leave out.
 *
 * A restore only adds: it never deletes, never brings back a password, session or API key, and
 * takes a copy of how things are first.
 */
import {
	COPY_KEPT_MS,
	copyId,
	copyTime,
	isCopyId,
	type CopyContents,
	type CopyReason,
	type RestoreRequest,
	type RestoreResult,
	type ServerCopy
} from '../../src/lib/core/protocol/account/admin-copies-protocol.ts';
import {
	normaliseEmail,
	usernameKey
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { localAccounts, type AccountEnv } from '../account/objects.ts';
import type { GameLedger } from '../game-ledger.ts';
import { localReports, type ReportBoxEnv } from '../report-box.ts';
import type { Workshop } from '../workshop.ts';
import type { AccountSummary } from './account.ts';
import { accountFolder, partFile, readFile, writeFile } from './files.ts';
import type { ItemSummary } from './workshop.ts';

export type CopiesEnv = Omit<AccountEnv, 'DATA'> &
	Pick<ReportBoxEnv, 'REPORTS'> & {
		COPIES: R2Bucket;
		GAME_LEDGER: DurableObjectNamespace<GameLedger>;
		WORKSHOPS: DurableObjectNamespace<Workshop>;
	};

/** What a copy holds, by name only; the data is in its other files. */
interface CopyIndex {
	reason: CopyReason;
	accounts: AccountSummary[];
	items: ItemSummary[];
	reports: { id: number; title: string }[];
	games: string[];
	/** Accounts that could not be copied. */
	failed: string[];
}

const DAY = 24 * 60 * 60 * 1000;

const workshopOf = (env: CopiesEnv) => env.WORKSHOPS.get(env.WORKSHOPS.idFromName('all'));
const ledgerOf = (env: CopiesEnv) => env.GAME_LEDGER.get(env.GAME_LEDGER.idFromName('all'));
const directoryOf = (env: CopiesEnv) =>
	env.ACCOUNT_DIRECTORY!.get(env.ACCOUNT_DIRECTORY!.idFromName('all'));

const summary = (id: string, index: CopyIndex): ServerCopy => ({
	id,
	at: copyTime(id),
	reason: index.reason,
	accounts: index.accounts.length,
	items: index.items.length,
	reports: index.reports.length,
	games: index.games.length,
	failed: index.failed.length
});

const readIndex = (env: CopiesEnv, id: string) =>
	isCopyId(id)
		? readFile<CopyIndex>(env.COPIES, partFile(id, 'index'))
		: Promise.resolve(undefined);

/** Every copy's id, newest first, those that broke off included. */
async function copyIds(env: CopiesEnv): Promise<string[]> {
	const ids: string[] = [];
	let cursor: string | undefined;
	do {
		const page = await env.COPIES.list({ delimiter: '/', cursor });
		ids.push(...page.delimitedPrefixes.map((prefix) => prefix.slice(0, -1)).filter(isCopyId));
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return ids.sort().reverse();
}

export async function listCopies(env: CopiesEnv): Promise<ServerCopy[]> {
	const copies = await Promise.all(
		(await copyIds(env)).map(async (id) => {
			const index = await readIndex(env, id);
			return index && summary(id, index);
		})
	);
	return copies.filter((copy) => copy !== undefined);
}

/** The newest copy, and the newest that holds every account, for the admins' warning. */
export async function newestCopies(
	env: CopiesEnv
): Promise<{ newest?: ServerCopy; full?: ServerCopy }> {
	let newest: ServerCopy | undefined;
	for (const id of await copyIds(env)) {
		const index = await readIndex(env, id);
		if (!index) continue;
		const copy = summary(id, index);
		newest ??= copy;
		if (copy.failed === 0) return { newest, full: copy };
	}
	return { newest };
}

async function newestIndex(env: CopiesEnv): Promise<CopyIndex | undefined> {
	for (const id of await copyIds(env)) {
		const index = await readIndex(env, id);
		if (index) return index;
	}
	return undefined;
}

/** Copies everything as it is now. */
export async function takeCopy(
	env: CopiesEnv,
	reason: CopyReason,
	now: number
): Promise<ServerCopy> {
	const id = copyId(now);
	// The last copy's accounts too, so one that dropped off the list is still copied.
	const known = new Set([
		...(await directoryOf(env).ids()),
		...((await newestIndex(env))?.accounts.map((account) => account.id) ?? [])
	]);
	const accounts: AccountSummary[] = [];
	const failed: string[] = [];
	// One after another: a copy is never in a hurry, and each account may be large.
	for (const account of known) {
		try {
			const saved = await localAccounts(env).user(account).saveCopy(accountFolder(id, account));
			if (saved) accounts.push(saved);
		} catch (error) {
			console.error(`Copy ${id}: account ${account} failed`, error);
			failed.push(account);
		}
	}
	const index: CopyIndex = {
		reason,
		accounts,
		items: await workshopOf(env).saveCopy(partFile(id, 'workshop')),
		reports: await localReports(env).saveCopy(partFile(id, 'reports')),
		games: await ledgerOf(env).saveCopy(partFile(id, 'history')),
		failed
	};
	await writeFile(env.COPIES, partFile(id, 'index'), index);
	return summary(id, index);
}

/**
 * Deletes the copies that would pass 30 days before the next night, so what someone deletes is
 * out of every copy within the 30 days the privacy policy gives.
 */
export async function dropOldCopies(env: CopiesEnv, now: number): Promise<void> {
	for (const id of await copyIds(env)) {
		if (copyTime(id) > now + DAY - COPY_KEPT_MS) continue;
		// The index first, so a copy half deleted is not listed.
		await env.COPIES.delete(partFile(id, 'index'));
		let more = true;
		while (more) {
			const page = await env.COPIES.list({ prefix: `${id}/` });
			if (page.objects.length) await env.COPIES.delete(page.objects.map((o) => o.key));
			more = page.truncated;
		}
	}
}

/** The nightly run: a new copy, then the old ones go. */
export async function nightlyCopy(env: CopiesEnv, now: number): Promise<void> {
	try {
		const copy = await takeCopy(env, 'nightly', now);
		console.log(`Copied ${copy.accounts} accounts, ${copy.items} items, ${copy.failed} failed`);
	} finally {
		// Even after a failed copy: what the privacy policy says is gone in 30 days is.
		await dropOldCopies(env, now);
	}
}

/** What a copy holds and what of it is gone now; undefined when there is no such copy. */
export async function compareCopy(env: CopiesEnv, id: string): Promise<CopyContents | undefined> {
	const index = await readIndex(env, id);
	if (!index) return undefined;
	const [items, reports, games] = await Promise.all([
		workshopOf(env).itemIds(),
		localReports(env).reportIds(),
		ledgerOf(env).gameIds()
	]);
	const state = (here: boolean) => (here ? ('here' as const) : ('gone' as const));
	const [itemsNow, reportsNow, gamesNow] = [new Set(items), new Set(reports), new Set(games)];
	return {
		copy: summary(id, index),
		accounts: await Promise.all(
			index.accounts.map(async (account) => ({
				...account,
				state: state((await localAccounts(env).user(account.id).standing()).state !== 'gone')
			}))
		),
		items: index.items.map(({ account: _account, ...item }) => {
			void _account;
			return { ...item, state: state(itemsNow.has(item.id)) };
		}),
		reports: index.reports.map((report) => ({
			...report,
			state: state(reportsNow.has(report.id))
		})),
		gamesGone: index.games.filter((game) => !gamesNow.has(game)).length
	};
}

/** Puts back what `asked` names from a copy; undefined when there is no such copy. */
export async function restoreCopy(
	env: CopiesEnv,
	id: string,
	asked: RestoreRequest,
	now: number
): Promise<RestoreResult | undefined> {
	const index = await readIndex(env, id);
	if (!index) return undefined;
	const before = await takeCopy(env, 'before-restore', now);
	const result: RestoreResult = {
		before: before.id,
		docs: 0,
		accounts: [],
		items: [],
		reports: 0,
		games: 0,
		withoutUsername: [],
		problems: []
	};
	for (const account of asked.accounts)
		await restoreAccount(env, id, index, account, asked, result);

	// After the accounts, so an item can come back with its author.
	const authors = new Map(index.items.map((item) => [item.id, item.account]));
	const accountsNow = await directoryOf(env).ids();
	// What it wrote is set aside whole (worker/set-aside.ts), so a second one would be in its way.
	const closed = new Set((await directoryOf(env).closing()).map((each) => each.id));
	const items = asked.items.filter((item) => {
		const author = authors.get(item);
		if (author && accountsNow.includes(author) && !closed.has(author)) return true;
		result.problems.push({
			id: item,
			problem: author ? (closed.has(author) ? 'closed' : 'no-author') : 'not-in-copy'
		});
		return false;
	});
	if (items.length) {
		const path = partFile(id, 'workshop');
		result.items = await workshopOf(env).putBack(path, items, accountsNow);
		const here = new Set(await workshopOf(env).itemIds());
		for (const item of items) {
			if (!here.has(item)) result.problems.push({ id: item, problem: 'not-in-copy' });
		}
	}
	if (asked.reports.length) {
		result.reports = await localReports(env).putBack(
			partFile(id, 'reports'),
			asked.reports,
			accountsNow
		);
	}
	if (asked.games) result.games = await ledgerOf(env).putBack(partFile(id, 'history'));
	return result;
}

async function restoreAccount(
	env: CopiesEnv,
	copy: string,
	index: CopyIndex,
	id: string,
	{ replace }: RestoreRequest,
	result: RestoreResult
): Promise<void> {
	const saved = index.accounts.find((account) => account.id === id);
	const problem = (problem: RestoreResult['problems'][number]['problem']) =>
		result.problems.push({ id, problem });
	if (!saved) return void problem('not-in-copy');
	const accounts = localAccounts(env);
	const user = accounts.user(id);
	const { state } = await user.standing();
	if (state === 'closed') return void problem('closed');
	const gone = state === 'gone';
	const address = accounts.address(normaliseEmail(saved.email) ?? saved.email);
	if (gone && !(await address.putBack(id))) return void problem('email-taken');
	const docs = await user.putBack(accountFolder(copy, id), replace);
	if (docs === undefined) {
		if (gone) await address.forget(id);
		return void problem('not-in-copy');
	}
	result.docs += docs;
	result.accounts.push(id);
	if (gone && saved.username) {
		if (await accounts.username(usernameKey(saved.username)).claim(id)) {
			await user.setUsername(saved.username);
		} else result.withoutUsername.push(id);
	}
}
