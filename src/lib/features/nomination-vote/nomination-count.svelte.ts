/**
 * The Storyteller's side of a vote on a nomination: opens it in the room, sends the count round
 * the table and records who voted in the game. The room holds the hands (`RoomHost.nominationVote`).
 */
import { untrack } from 'svelte';
import type { CharacterLookup, DayEntryId, SeatId } from '#lib/core/model/index.ts';
import { phoneVote } from '#lib/core/sync/phone-vote.ts';
import {
	countedHands,
	voteCounted,
	type ClientMessage,
	type NominationOutcome
} from '#lib/core/sync/room.ts';
import { nominationLog, voteOutcome } from '#lib/core/rules/day/nomination-log.ts';
import { publicOutcome } from '#lib/core/sync/public-history.ts';
import { todaysNominations, type NominationPair } from '#lib/core/rules/day/nominations.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { historyOf, tableState } from '#lib/features/room/table-state.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { Countdown } from './countdown.svelte.ts';
import type { DialPress } from './vote-clock.ts';

/** How long the clock hand rests on each player. */
const STEP_MS = 1000;
/** How long what came of a vote stays on the clock, unless it is closed or someone nominates. */
const OUTCOME_MS = 8000;

interface Context {
	grimoire: Grimoire;
	characters: CharacterLookup;
	/** It is the day: a vote left open as night falls is over. */
	day: boolean;
}

export class NominationCount {
	readonly #context: () => Context;
	/** The count is going round by itself. */
	running = $state(false);
	/** The last vote a player's own nomination opened that was recorded here. */
	#heard: string | undefined;
	#timer: ReturnType<typeof setInterval> | undefined;

	/** The Storyteller has the accusation and the defence heard apart, in a call with voice. */
	readonly #apart: () => boolean;

	/** `onNominated`: a player's own nomination was just recorded, for what it sets off. */
	constructor(
		context: () => Context,
		onNominated: (pair: NominationPair) => void,
		apart: () => boolean = () => false
	) {
		this.#context = context;
		this.#apart = apart;
		$effect(() => {
			const { vote } = this;
			if (!vote) return;
			if (!this.#context().day) return this.close();
			if (this.#entry) return;
			// Heard once from a player's phone, so it goes in the day's log here. Otherwise a
			// nomination taken back, or a day that is over, takes its vote with it.
			if (!vote.byPlayer || this.#heard === vote.voteId) return this.close();
			this.#heard = vote.voteId;
			const pair = { nominator: vote.nominator, nominee: vote.nominee };
			untrack(() => {
				if (this.#context().grimoire.run({ type: 'Nominate', ...pair })) onNominated(pair);
				else this.close();
			});
		});
		$effect(() => () => this.pause());
		const told = $derived(this.vote?.outcome && this.vote.voteId);
		$effect(() => {
			if (!told) return;
			const timer = setTimeout(() => this.close(), OUTCOME_MS);
			return () => clearTimeout(timer);
		});
	}

	/** The 3, 2, 1 at the start of the nomination. */
	readonly #countdown = new Countdown(() => this.vote);

	/** The room's open vote on this game's nomination. */
	readonly vote = $derived.by(() => {
		const vote = roomHost().nominationVote;
		return vote?.gameId === this.#context().grimoire.game.gameId ? vote : undefined;
	});
	/** The nomination being voted on, in today's log. */
	readonly #entry = $derived.by(() => {
		const { vote } = this;
		return todaysNominations(this.#context().grimoire.game).findLast(
			(n) => vote && n.nominator === vote.nominator && n.nominee === vote.nominee
		);
	});
	/** The table as the town sees it, whose votes phones count. */
	readonly seats = $derived.by(() => {
		const { grimoire, characters } = this.#context();
		return this.vote ? tableState(roomHost(), grimoire.game, characters).seats : [];
	});
	/** It is the day, whose player on the block the board marks. */
	readonly day = $derived.by(() => this.#context().day);
	/** Hands can still go up: the votes aren't recorded yet. */
	readonly open = $derived(!!this.vote && !this.vote.outcome);
	readonly done = $derived(!!this.vote && voteCounted(this.vote));
	/**
	 * What a tap on the clock does: on to the defence when it is heard apart, start or pause the
	 * count, then save the votes.
	 */
	readonly step = $derived.by((): DialPress => {
		const step = this.#stepNow();
		return this.#countdown.left ? { ...step, disabled: true } : step;
	});

	#stepNow(): DialPress {
		if (this.vote?.outcome)
			return { icon: 'check', label: t('common.close'), act: () => this.close() };
		if (this.done)
			return { icon: 'check', label: t('nomination-vote.save'), act: () => this.record() };
		if (this.vote && !this.vote.counted && !this.vote.defending && this.#apart())
			return { icon: 'forward', label: t('nomination-vote.defend'), act: () => this.defend() };
		if (this.vote?.counting === 'together')
			return { icon: 'vote', label: t('nomination-vote.reveal'), act: () => this.run() };
		return this.running
			? { icon: 'timerPause', label: t('nomination-vote.pause'), act: () => this.pause() }
			: { icon: 'timerStart', label: t('nomination-vote.start'), act: () => this.run() };
	}

	#send(message: ClientMessage): boolean {
		return roomHost().send(message);
	}

	/** Opens the vote on a nomination just recorded. False when the room can't be reached. */
	start(pair: NominationPair): boolean {
		const { grimoire, characters } = this.#context();
		const { seats } = tableState(roomHost(), grimoire.game, characters);
		const vote = phoneVote(grimoire.game, seats, pair.nominee, characters);
		this.pause();
		return (
			!!vote &&
			this.#send({ type: 'open-nomination-vote', voteId: crypto.randomUUID(), ...pair, ...vote })
		);
	}

	/** On from the accusation to the defence. */
	defend(): void {
		const { vote } = this;
		if (vote) this.#send({ type: 'nomination-defence', voteId: vote.voteId });
	}

	/** Starts the count, or goes on with it: round the table, or everyone at once. */
	run(): void {
		if (this.vote?.counting === 'together') return this.#move(this.vote.order.length);
		if (this.running || !this.vote) return;
		this.running = true;
		this.#next();
		this.#timer = setInterval(() => this.#next(), STEP_MS);
	}

	pause(): void {
		clearInterval(this.#timer);
		this.running = false;
	}

	/** The next player. */
	#next(): void {
		if (!this.vote || this.done) return this.pause();
		this.#move(this.vote.counted + 1);
	}

	#move(counted: number): void {
		const { vote } = this;
		if (vote) this.#send({ type: 'move-nomination-vote', voteId: vote.voteId, counted });
	}

	/** A seat tapped while a vote is open: its hand goes up or down. */
	hand(seatId: SeatId): void {
		const { vote } = this;
		if (!vote) return;
		const up = !vote.hands.includes(seatId);
		this.#send({ type: 'nomination-hand', voteId: vote.voteId, seatId, up });
	}

	/** Records the counted hands on the nomination, and says what came of it. */
	record(): void {
		const { vote } = this;
		const entry = this.#entry;
		if (!vote || !entry) return this.close();
		const { grimoire } = this.#context();
		const voters = countedHands(vote);
		grimoire.run({ type: 'RecordVotes', entryId: entry.entryId, voters });
		const outcome = this.#outcome(entry.entryId, !!vote.secret);
		if (!outcome) return this.close();
		this.pause();
		this.#send({ type: 'nomination-outcome', voteId: vote.voteId, outcome });
	}

	/**
	 * What came of the votes just recorded, as the table saw them; none in a game with no number
	 * to reach. After a secret vote it is for this device alone, which the room sees to.
	 */
	#outcome(entryId: DayEntryId, secret: boolean): NominationOutcome | undefined {
		const { grimoire, characters } = this.#context();
		const { game } = grimoire;
		if (!secret) {
			const at = todaysNominations(game).findIndex((n) => n.entryId === entryId);
			return publicOutcome(historyOf(grimoire.open.session.log, game, characters), at);
		}
		const log = nominationLog(game.today);
		const nomination = log.find((n) => n.entryId === entryId);
		const outcome = nomination && voteOutcome(log, nomination);
		if (!outcome) return undefined;
		const before = outcome.before?.nominee;
		return { result: outcome.result, ...(before ? { before } : {}) };
	}

	close(): void {
		this.pause();
		const voteId = this.vote?.voteId;
		this.#send({ type: 'close-nomination-vote', ...(voteId ? { voteId } : {}) });
	}
}
