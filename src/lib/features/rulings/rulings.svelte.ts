/**
 * The signed-in account's questions about rulings (plan M159, Trevor 2026-12-23), from
 * `worker/rulings/`: what it agreed to get, what it was asked and what it asked. Read when someone
 * signs in, when the app comes back to the front, and when the live line says something changed.
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { rulingsLine } from './rulings-line.svelte.ts';
import {
	RULINGS_API,
	rulingActionApi,
	type AskedRuling,
	type ReceivedRuling,
	type RulingAction,
	type RulingAudience,
	type RulingBoard,
	type RulingQuestion,
	type RulingsResponse
} from '#lib/core/protocol/rulings/rulings-protocol.ts';

let data = $state.raw<RulingsResponse>();
let error = $state('');
/** How many answers to a question of yours were on the screen, by question. */
let seen = $state.raw<Record<string, number>>({});
/** Bumped when the account changes, so an answer for the previous one is dropped. */
let generation = 0;

const act = <T>(action: RulingAction, body: object): Promise<T> =>
	call<T>(rulingActionApi(action), 'POST', body);

function keep(answer: RulingsResponse, started: number): void {
	if (started !== generation) return;
	data = answer;
	rulingsLine.need(answer.public || !!rulings.open);
	error = '';
}

async function change(action: RulingAction, body: object): Promise<void> {
	const started = generation;
	try {
		keep(await act<RulingsResponse>(action, body), started);
	} catch (e) {
		// Closed, or nobody left to ask: the list says what changed.
		if (e instanceof AccountApiError && e.status === 409) void rulings.load();
		throw e;
	}
}

/** Who a question goes to: people by account id, and the general public or not. */
interface Whom {
	to: string[];
	public: boolean;
}

export const rulings = {
	/** Undefined until loaded, and while signed out. */
	get data(): RulingsResponse | undefined {
		return data;
	},
	/** Why they couldn't be loaded; empty when they were. */
	get error(): string {
		return error;
	},
	/** Asked of you, open and not answered yet, the newest first. */
	get waiting(): ReceivedRuling[] {
		return data?.received.filter((ruling) => ruling.state === 'open' && !ruling.mine) ?? [];
	},
	get answered(): ReceivedRuling[] {
		return data?.received.filter((ruling) => ruling.mine) ?? [];
	},
	/** Your question that is still open; a new one closes it, so there is one at most. */
	get open(): AskedRuling | undefined {
		return data?.asked.find((ruling) => ruling.state === 'open');
	},
	/** Your questions that are over, the newest first. */
	get before(): AskedRuling[] {
		return data?.asked.filter((ruling) => ruling.state !== 'open') ?? [];
	},
	get unseen(): number {
		const open = rulings.open;
		return open ? Math.max(0, open.answers.length - (seen[open.id] ?? 0)) : 0;
	},
	see({ id, answers }: AskedRuling): void {
		if (seen[id] !== answers.length) seen = { ...seen, [id]: answers.length };
	},
	async load(): Promise<void> {
		if (account.status !== 'signed-in') return;
		const started = generation;
		try {
			keep(await call<RulingsResponse>(RULINGS_API), started);
		} catch (e) {
			if (started !== generation) return;
			error = e instanceof Error ? e.message : String(e);
			if (!(e instanceof AccountApiError)) reportError(e, { area: 'friends', notify: false });
		}
	},
	/** Whether you get questions from your friends, the general public, or a group by its chat. */
	agree: (from: string, on: boolean) => change('agree', { from, on }),
	/** The games you know, in place of the ones before. */
	know: (games: string[]) => change('games', { games }),
	/** Who you may ask about `gameId`, `RulingQuestion.gameId`. */
	people: (room: string | undefined, gameId: string | undefined) =>
		act<RulingAudience>('people', { room, gameId }),
	ask: (question: RulingQuestion, whom: Whom, room?: string, board?: string) =>
		change('ask', { question, ...whom, room, board }),
	askMore: (id: string, whom: Whom, room?: string) => change('ask-more', { id, ...whom, room }),
	answer: (id: string, pick: string, why: string) => change('answer', { id, pick, why }),
	/** Empty closes it without a ruling. */
	rule: (id: string, ruling: string) => change('rule', { id, ruling }),
	block: (id: string, line: number) => change('block', { id, line }),
	board: async (id: string): Promise<string> => (await act<RulingBoard>('board', { id })).board
};

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void rulings.load();
	});
}
rulingsLine.onChanged(() => void rulings.load());
account.onChange((user) => {
	generation++;
	data = undefined;
	rulingsLine.need(false);
	seen = {};
	error = '';
	if (user) void rulings.load();
});
// Loaded once someone is already signed in (waiting.svelte.ts).
if (account.user) void rulings.load();
