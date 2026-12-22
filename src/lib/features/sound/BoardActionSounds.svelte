<script lang="ts">
	import { untrack } from 'svelte';
	import { alignmentOf, type CharacterLookup, type Game } from '#lib/core/model/index.ts';
	import {
		actionsTaken,
		heardState,
		type ActionState,
		type PlayerMoment
	} from '#lib/core/sound/soundboard.ts';
	import { appearsDead } from '#lib/core/sync/public-projection.ts';
	import { liveDayTimer } from '#lib/features/day/day-timer.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { momentSound } from './moment-sounds.svelte.ts';
	import { soundPacks } from './sound-packs.svelte.ts';
	import { soundboard } from './soundboard.svelte.ts';

	/**
	 * Plays the sound of each moment the Storyteller's board moves through (plan U7; on by
	 * default, Trevor 2026-11-19): Dusk, Dawn, an execution and the game ending, and those a sound
	 * pack adds (2026-12-22): the game starting, a player dying and the day timer starting.
	 * A player's own death, win or loss goes to their phone alone.
	 * Only what changes while the board is open plays, never the state it opened with.
	 */
	interface Props {
		game: Game;
		characters: CharacterLookup;
		phase: ActionState['phase'];
		/** The game's ending, with the alignment that won. */
		ended?: { winner?: string };
		/** History shows an earlier state of the game, whose changes nobody made just now. */
		lookingBack?: boolean;
	}
	let { game, characters, phase, ended, lookingBack = false }: Props = $props();

	const inPlay = $derived(Object.values(game.seats).filter((seat) => !seat.notInPlay));
	const now = $derived<ActionState>({
		phase,
		executions: [...game.pastDays, game.today]
			.flatMap((day) => day.entries)
			.filter((entry) => entry.kind === 'execution').length,
		ended: !!ended,
		dead: inPlay.filter((seat) => appearsDead(seat, characters)).map((seat) => seat.seatId),
		timerRunning: liveDayTimer.running,
		timerFresh: liveDayTimer.fresh
	});

	/** Plays a moment on the phones of the players in these seats alone; the members it reached. */
	function playOwn(moment: PlayerMoment, seats: readonly string[]): string[] {
		const sound = momentSound(moment);
		const members = roomHost()
			.members.filter((m) => m.seatId && seats.includes(m.seatId))
			.map((m) => m.memberId);
		if (!sound || (!members.length && soundPacks.trial === undefined)) return [];
		soundboard.play(sound, moment, { after: true, members });
		return members;
	}

	function played(was: ActionState, after: ActionState): void {
		const died = after.dead.filter((id) => !was.dead.includes(id));
		for (const [i, action] of actionsTaken(was, after).entries()) {
			// Whoever died hears their own sound in place of the room's.
			const except = action === 'playerDies' ? playOwn('youDie', died) : [];
			// The first night begins the game: with no sound of its own, it is Dusk.
			const moment = action === 'gameStart' && !momentSound(action) ? 'dusk' : action;
			const sound = momentSound(moment);
			if (sound)
				soundboard.play(sound, moment, {
					after: i > 0,
					...(except.length ? { except } : {})
				});
			if (action === 'execution') playOwn('youDie', died);
			if (action === 'gameEnd') playResults();
		}
	}

	/** Each player hears whether they won, by their alignment at the end. */
	function playResults(): void {
		const winner = ended?.winner;
		if (!winner) return;
		const seats = inPlay.map((seat) => seat.seatId).filter((id) => alignmentOf(game, id));
		const won = (id: string) => alignmentOf(game, id) === winner;
		playOwn('youWin', seats.filter(won));
		playOwn(
			'youLose',
			seats.filter((id) => !won(id))
		);
	}

	// The demo game's board closing ends the try of a pack there.
	$effect(() => () => (soundPacks.trial = undefined));

	let before: ActionState | undefined;
	$effect(() => {
		if (lookingBack) {
			before = undefined;
			return;
		}
		const after = now;
		const was = before;
		before = heardState(was, after);
		if (was) untrack(() => played(was, after));
	});
</script>
