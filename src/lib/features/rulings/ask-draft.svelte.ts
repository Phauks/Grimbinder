/**
 * A question as the Storyteller writes it, by game, so turning to the night and back keeps it, and
 * the people picked last are still picked for that game's next question. Never stored.
 */
import type { GameId } from '#lib/core/model/index.ts';
import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import type { AnswerKind } from './answer-kinds.ts';

export class AskDraft {
	text = $state('');
	/** What it may be answered with. */
	kind = $state<AnswerKind>('yes-no');
	/** The answers written out, for the kind `list`. */
	own = $state.raw<string[]>([]);
	/** Off for every question, so the board only goes when the Storyteller says so. */
	grim = $state(false);
	/** Nobody until the Storyteller picks them (Trevor, 2026-12-23). */
	to = $state.raw<ChatPerson[]>([]);

	/** How many people of the general public it goes to at most; 0 while they aren't picked. */
	strangers = $state(0);

	constructor() {
		this.clear();
	}
	/** Once it is asked: the next question starts empty, to the same people. The general public is picked each time. */
	clear(): void {
		this.text = '';
		this.kind = 'yes-no';
		this.own = [];
		this.grim = false;
		this.strangers = 0;
	}
}

// Each draft is reactive itself; which game has one is only looked up.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const drafts = new Map<GameId, AskDraft>();
export function draftFor(gameId: GameId): AskDraft {
	let draft = drafts.get(gameId);
	if (!draft) drafts.set(gameId, (draft = new AskDraft()));
	return draft;
}

/** The game the open question was asked from, for its ruling's note; one question is open at a time. */
const ASKED_KEY = 'grim-games:ruling-asked:v1';
export function rememberGame(question: string, gameId: GameId): void {
	writeStored(ASKED_KEY, { question, gameId });
}
export function askedFrom(question: string, gameId: GameId): boolean {
	const kept = readStored(ASKED_KEY) as { question?: unknown; gameId?: unknown } | undefined;
	return kept?.question === question && kept.gameId === gameId;
}
