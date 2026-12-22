/** This device's side of saved games following the account (`games-sync.svelte.ts`). */
import { untrack } from 'svelte';
import { account } from '#lib/features/account/account.svelte.ts';
import { firstSignIn } from '#lib/features/account/first-sign-in.svelte.ts';
import { accountSync } from '#lib/features/account/sync/sync.svelte.ts';
import { endedGames, parseEndedGame } from '#lib/features/board/device-notes.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { lastGame } from '#lib/features/game/last-game.svelte.ts';
import { deviceGameStore } from '#lib/features/game/session.svelte.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { recapShares } from '#lib/features/history/recap-share.ts';
import { gameFeedback } from '#lib/features/room/game-feedback.svelte.ts';
import { gameResults } from '#lib/features/room/game-result.ts';
import { readStored, readStoredText, writeStored, writeStoredText } from '#lib/ui/stored.ts';
import { arrivedGames } from './arrived-games.svelte.ts';
import { besideKey, KEPT_BESIDE } from './game-docs.ts';
import {
	gamesToOffer,
	syncGames,
	type GameBook,
	type GamesInAccount,
	type GamesOnDevice
} from './sync-games.ts';

const KIND = 'game';
const BOOKS_KEY = 'grim-games:games-sync:v1';
/** Changes are sent once play pauses this long, and at the latest after `LATEST_MS`. */
const PAUSE_MS = 3000;
const LATEST_MS = 20_000;
/** An open game's night step and layout change without a save, so they are looked at this often. */
const LOOK_EVERY_MS = 60_000;

const onDevice: GamesOnDevice = {
	ids: async () => (await deviceGameStore().ids()).filter((id) => !isSideGame(id)),
	async read(gameId) {
		const saved = await deviceGameStore()
			.load(gameId)
			// Saved by another build: it can't be opened here, so it isn't sent either.
			.catch(() => undefined);
		if (!saved) return undefined;
		const beside = KEPT_BESIDE.flatMap((part) => {
			const text = readStoredText(besideKey(part, gameId));
			return text === undefined ? [] : [[part, text] as const];
		});
		const ended = endedGames.read()[gameId];
		const result = gameResults.read(gameId);
		const recap = recapShares.read(gameId);
		return {
			saved,
			beside: Object.fromEntries(beside),
			...(ended ? { ended } : {}),
			...(result ? { result } : {}),
			...(recap ? { recap } : {})
		};
	},
	async write({ saved, beside, ended, result, recap }) {
		const { gameId } = saved;
		await deviceGameStore().save(saved);
		for (const part of KEPT_BESIDE) writeStoredText(besideKey(part, gameId), beside[part]);
		endedGames.set(gameId, parseEndedGame(ended));
		gameResults.set(gameId, result);
		recapShares.set(gameId, recap);
		gameSettings.reread(gameId);
	},
	async delete(gameId) {
		await deviceGameStore().delete(gameId);
		for (const part of KEPT_BESIDE) writeStoredText(besideKey(part, gameId), undefined);
		endedGames.set(gameId, undefined);
		gameFeedback.forget(gameId);
		gameSettings.reread(gameId);
	}
};

const inAccount: GamesInAccount = {
	docs: () => accountSync.docs(KIND).filter((doc) => !isSideGame(doc.id)),
	waiting: (id) => accountSync.waiting(KIND, id),
	deletedRev: (id) => accountSync.deletedRev(KIND, id),
	save: (id, body, baseRev) => accountSync.save(KIND, id, body, baseRev)
};

/** Each account's book on this device, by account id. */
let books: Record<string, GameBook> | undefined;
function allBooks(): Record<string, GameBook> {
	const raw = readStored<Record<string, GameBook>>(BOOKS_KEY);
	return (books ??= typeof raw === 'object' && raw !== null ? raw : {});
}
const bookOf = (userId: string): GameBook => (allBooks()[userId] ??= { games: {} });

const keepBooks = () => writeStored(BOOKS_KEY, allBooks());

const active = () =>
	account.user && accountSync.ready && accountSync.enabled(KIND) ? account.user.id : undefined;

/** Whether this device's games follow the account yet; joins them when nothing is to be asked. */
async function joined(userId: string, book: GameBook): Promise<boolean> {
	if (book.joined) return true;
	if (!accountSync.pulled) return false;
	// Games the account doesn't have wait for the first sign-in sheet's answer.
	if (!firstSignIn.answered(userId) && (await gamesToOffer(onDevice, inAccount, book)).length > 0)
		return false;
	book.joined = true;
	return true;
}

async function pass(): Promise<void> {
	const userId = active();
	if (!userId) return;
	const book = bookOf(userId);
	if (!(await joined(userId, book)) || active() !== userId) return;
	const sent = new Set(savedGameChanges.list);
	try {
		const moved = await syncGames(onDevice, inAccount, book, {
			has: (id) => savedGameChanges.list.has(id),
			settled: (id) => savedGameChanges.settled(id),
			changed: (id) => savedGameChanges.changed(id)
		});
		if (moved.length > 0) {
			arrivedGames.add(moved);
			void lastGame.refresh();
		}
	} finally {
		// Another account on this device looks at the games changed here again.
		for (const [id, other] of Object.entries(allBooks())) {
			if (id === userId) continue;
			for (const gameId of sent) if (other.games[gameId]) other.games[gameId].sig = '';
		}
		keepBooks();
	}
}

/** One pass at a time; one asked for meanwhile runs after it. */
let running: Promise<void> | undefined;
let again = false;
function run(): Promise<void> {
	again = running !== undefined;
	return (running ??= (async () => {
		do {
			again = false;
			await pass();
		} while (again);
	})()
		.catch((e: unknown) => void reportError(e, { area: 'account', notify: false }))
		.finally(() => (running = undefined)));
}

let timer: ReturnType<typeof setTimeout> | undefined;
let firstWaiting: number | undefined;
/** Runs a pass once changes pause, or when the first has waited long enough. */
function soon(): void {
	if (!active()) return;
	const now = Date.now();
	firstWaiting ??= now;
	clearTimeout(timer);
	timer = setTimeout(
		() => {
			firstWaiting = undefined;
			void run();
		},
		Math.max(0, Math.min(PAUSE_MS, firstWaiting + LATEST_MS - now))
	);
}

/** Looks at the games opened since the page loaded: what is beside them may have changed. */
function look(): void {
	if (!active()) return;
	for (const gameId of savedGameChanges.openedGames) savedGameChanges.changed(gameId);
}

let started = false;
/** Follows the account from now on; signing out only pauses it. */
export function start(): void {
	if (started) return;
	started = true;
	savedGameChanges.onChange(soon);
	savedGameChanges.onDelete((gameId) => {
		const userId = active();
		if (!userId || !bookOf(userId).games[gameId]) return;
		const { aside } = bookOf(userId).games[gameId];
		delete bookOf(userId).games[gameId];
		keepBooks();
		if (!aside) void accountSync.remove(KIND, gameId);
	});
	document.addEventListener('visibilitychange', () => {
		look();
		if (document.visibilityState === 'hidden') void run();
	});
	setInterval(look, LOOK_EVERY_MS);
	$effect.root(() => {
		$effect(() => {
			if (!active()) return;
			void accountSync.pulled;
			accountSync.docs(KIND);
			untrack(() => void run());
		});
	});
}

/** The first sign-in sheet's count: this device's games the account doesn't have. */
export async function offerCount(): Promise<number> {
	const userId = account.user?.id;
	if (!userId || bookOf(userId).joined) return 0;
	return (await gamesToOffer(onDevice, inAccount, bookOf(userId))).length;
}

/** The sheet's yes: this device's games join the account. */
export async function join(): Promise<void> {
	const userId = account.user?.id;
	if (!userId) return;
	bookOf(userId).joined = true;
	await run();
}

/** The sheet's no: this device's games stay here, and the account's are added beside them. */
export async function setAside(): Promise<void> {
	const userId = account.user?.id;
	if (!userId) return;
	const book = bookOf(userId);
	for (const id of await gamesToOffer(onDevice, inAccount, book))
		book.games[id] = { rev: 0, sig: '', aside: true };
	book.joined = true;
	await run();
}
