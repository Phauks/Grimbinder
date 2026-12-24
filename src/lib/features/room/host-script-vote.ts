import type { ClientMessage } from '#lib/core/sync/room.ts';
import type { ScriptVoteKind, ScriptVoteOption, VoteSubject } from '#lib/core/sync/script-vote.ts';

/** The Storyteller's side of the vote on the next script (core/sync/script-vote.ts). */
export class HostScriptVote {
	#send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/**
	 * Opens a vote on the next script, replacing any open one, with a time limit in minutes
	 * if given, and the count shown to players when `showTally`. False when offline.
	 */
	open(
		kind: ScriptVoteKind,
		options: ScriptVoteOption[],
		minutes?: number,
		subject: VoteSubject = 'script',
		showTally = false
	): boolean {
		return this.#send({
			type: 'open-script-vote',
			voteId: crypto.randomUUID(),
			kind,
			options,
			...(minutes !== undefined ? { minutes } : {}),
			...(subject !== 'script' ? { subject } : {}),
			...(showTally ? { showTally } : {})
		});
	}

	/** Shows players the open script vote's count, or hides it (Trevor, 2026-10-26). */
	showTally(show: boolean): void {
		this.#send({ type: 'script-vote-tally', show });
	}

	/** Ends the script vote at once (Trevor, 2026-10-30). */
	end(): void {
		this.#send({ type: 'end-script-vote' });
	}

	close(): void {
		this.#send({ type: 'close-script-vote' });
	}
}
