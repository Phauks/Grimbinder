<script lang="ts" module>
	import { ChatTally } from '#lib/core/twitch/chat-guesses.ts';
	import type { PanelVote } from '#lib/core/twitch/panel.ts';
	import { ViewerPanel } from './viewer-panel.ts';

	/** The game this device streams, which goes on from one of its screens to the next. */
	interface Streamed {
		room: string;
		tally: ChatTally;
		/** When !game was last answered. */
		answered: number;
		/** A prediction was opened, or tried: once a game. */
		predicted: boolean;
		last?: StreamGame;
		/** The game's nominations so far, for the viewer panel. */
		votes: PanelVote[];
		panel?: ViewerPanel;
		/** When this device first had it, for a prediction that waits for people's yeses. */
		since: number;
		/** The stream was ended before the game: chat and the video hear no more of it. */
		stopped?: true;
	}
	let streamed: Streamed | undefined;
	/** Runs from one of the game's screens going until the next comes; without one, they left. */
	let leaving: ReturnType<typeof setTimeout> | undefined;
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { StreamGame } from '#lib/core/stream/stream-protocol.ts';
	import {
		chatCommand,
		guessShares,
		namedSeat,
		topGuesses
	} from '#lib/core/twitch/chat-guesses.ts';
	import { momentsBetween, type GameMoment } from '#lib/core/twitch/moments.ts';
	import { PANEL_RENEW_MS } from '#lib/core/twitch/panel.ts';
	import { guessQuestion } from '#lib/core/rules/spectator-guesses.ts';
	import {
		alignmentLabel,
		gameRuleset,
		winningTeamIds
	} from '#lib/features/reference/game-words.svelte.ts';
	import { guessTitle } from '#lib/features/reference/guess-title.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { ChatReader } from './chat-reader.ts';
	import { panelGame, votesWith } from './panel-game.ts';
	import { prediction } from './prediction.ts';
	import { gameAnswer } from './script-answer.ts';
	import { markMoment, sayInChat, twitch } from './twitch-account.svelte.ts';

	/**
	 * A streamed game and the streamer's Twitch channel (plan M227), nothing on this screen. Their
	 * own device does it all: it counts whom chat guesses and sends the room only the totals,
	 * answers !game, opens and settles the prediction, and marks the game's moments.
	 */
	let { call }: { call: VoiceCall } = $props();

	/** The page moves at most this often, and the room is told no more. */
	const TELL_MS = 3000;
	/** `!game` is answered once in this long, however many ask. */
	const ANSWER_MS = 30_000;
	/** How many of chat's guesses the line after the game names. */
	const NAMED = 3;
	const CHECK_MS = 10 * 60 * 1000;
	const LEFT_MS = 10_000;
	/**
	 * A prediction on the players themselves names those who said yes by then, and can't be changed.
	 */
	const ASKED_MS = 60_000;
	/** Twitch's most and fewest outcomes (https://dev.twitch.tv/docs/api/reference/#create-prediction). */
	const MOST_OUTCOMES = 10;
	const FEWEST_OUTCOMES = 2;

	const live = $derived(call.stream?.live);
	const mine = $derived(!!live && live.by === call.you);
	const over = $derived(call.stream?.over);
	const choices = $derived(twitch.choices);
	const game = $derived(mine ? call.streamGame : undefined);
	/**
	 * Who is on the hidden team; none for a game where nobody hides. Of one played without a board
	 * (cards, words, an open table) chat guesses who will win: this device doesn't have its words.
	 */
	const title = $derived.by(() => {
		if (!game) return undefined;
		if (game.party !== undefined) return t('twitch.guess.winner');
		const question = guessQuestion(gameRuleset(), game.seats.length);
		return question && guessTitle(question.team);
	});
	const guessing = $derived(choices.guesses && !!title);
	const reading = $derived(guessing || (mine && choices.script));

	const failed = (error: unknown) => console.warn('twitch', error);
	const nameOf = ({ name, number }: StreamGame['seats'][number]) =>
		name ?? t('stream.page.player', { number });

	function current(): Streamed {
		const room = call.code ?? '';
		if (streamed?.room !== room)
			streamed = {
				room,
				tally: new ChatTally(),
				answered: 0,
				predicted: prediction.runs(room),
				votes: [],
				since: Date.now()
			};
		return streamed;
	}

	let changes = $state(0);
	function heard(viewer: string, text: string): void {
		const command = chatCommand(text);
		if (!command) return;
		const now = current();
		if (command.kind === 'guess') {
			const seatId = guessing && namedSeat(command.who, game?.seats ?? []);
			if (seatId && now.tally.guess(viewer, seatId)) changes++;
		} else if (choices.script && game && Date.now() - now.answered >= ANSWER_MS) {
			now.answered = Date.now();
			gameAnswer(game)
				.then((answer) => (answer ? sayInChat(answer) : undefined))
				.catch(failed);
		}
	}
	$effect(() => {
		if (!reading) return;
		const reader = new ChatReader((viewer, text) => heard(viewer, text));
		return () => reader.stop();
	});

	/** Tells the room the totals: a new link has none, so it is told at once. */
	function tell(): void {
		if (!guessing || !title) return;
		const { tally } = current();
		call.streamOwn({
			type: 'stream-chat',
			chat: { when: choices.when, title, ...tally.totals() }
		});
	}
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		void live?.at;
		void choices.when;
		void title;
		if (guessing) untrack(tell);
		// Turned off, not only another screen of the same game.
		else if (mine && !choices.guesses) call.streamOwn({ type: 'stream-chat', chat: null });
	});
	$effect(() => {
		if (!changes || !guessing || timer) return;
		timer = setTimeout(() => {
			timer = undefined;
			tell();
		}, TELL_MS);
	});

	function wordsOf(moment: GameMoment): string {
		if (moment.kind === 'phase') return phaseText(moment.now);
		return t(`twitch.mark.${moment.kind}`, { name: nameOf(moment.seat) });
	}
	/** Each change of the game: its moments marked, and the prediction opened on its first day. */
	$effect(() => {
		const next = game;
		if (!next) return;
		untrack(() => {
			const now = current();
			const moments = momentsBetween(now.last, next);
			now.last = next;
			if (choices.marks && moments.length)
				markMoment(intl.list(moments.map(wordsOf))).catch(failed);
		});
	});
	$effect(() => {
		if (!choices.predict || game?.now?.kind !== 'day') return;
		untrack(() => {
			const now = current();
			const teams = winningTeamIds().map((id) => ({ id, name: alignmentLabel(id) }));
			if (now.predicted || teams.length < 2) return;
			now.predicted = true;
			prediction.open(now.room, t('twitch.predict.title'), teams).catch(failed);
		});
	});

	/** A game with no board has no first day: it opens once people had a minute to say yes. */
	$effect(() => {
		const next = game;
		if (!choices.predict || next?.party === undefined) return;
		const { length } = next.seats;
		if (length < FEWEST_OUTCOMES || length > MOST_OUTCOMES) return;
		const now = untrack(current);
		if (now.predicted) return;
		const wait = setTimeout(
			() => {
				now.predicted = true;
				const players = next.seats.map((seat) => ({
					id: seat.seatId,
					name: nameOf(seat),
					person: !!seat.name
				}));
				prediction.open(now.room, t('twitch.predict.title'), players).catch(failed);
			},
			Math.max(0, now.since + ASKED_MS - Date.now())
		);
		return () => clearTimeout(wait);
	});

	/** Someone it names took their yes back: Twitch can't take a name off one, so it ends. */
	$effect(() => {
		const next = game;
		if (!next) return;
		const named = next.seats.filter(({ name }) => name).map(({ seatId }) => seatId);
		prediction.keepNamed(untrack(() => call.code) ?? '', named).catch(failed);
	});

	/** The page came back from the browser's history, where its closing emptied the panel. */
	let returns = $state(0);
	/** The panel on the streamer's channel: the game as it is now, with chat's guesses. */
	$effect(() => {
		void changes;
		void returns;
		const next = game;
		if (!choices.panel || !next) return;
		const shown = guessing && choices.when === 'live' ? title : undefined;
		untrack(() => {
			const now = current();
			now.votes = votesWith(now.votes, next);
			now.panel ??= new ViewerPanel();
			const guesses = shown && { title: shown, shares: guessShares(now.tally.totals()) };
			now.panel.show(panelGame(next, now.votes, guesses || undefined)).catch(failed);
		});
	});
	/** Nothing is left on the channel once it is turned off or the stream ends. */
	$effect(() => {
		if (choices.panel && mine) return;
		untrack(() => streamed?.panel?.show(undefined).catch(failed));
	});

	/** The room says the stream is off, with its game still on. */
	$effect(() => {
		if (!call.stream || over) return;
		const stopped = !mine;
		untrack(() => {
			if (!streamed) return;
			const ended = stopped && !streamed.stopped && streamed.last?.party !== undefined;
			streamed.stopped = stopped || undefined;
			// A game with no board isn't over as the room sees it: this is all the end it has.
			if (!ended) return;
			prediction.settle(streamed.room, undefined).catch(failed);
			sayGuesses(streamed);
			streamed = undefined;
		});
	});

	/** After the game, for a streamer who kept the guesses until then. */
	function guessesLine({ tally, last }: Streamed): string | undefined {
		const names = topGuesses(tally.totals(), NAMED).flatMap(({ seatId, share }) => {
			const seat = last?.seats.find((s) => s.seatId === seatId);
			return seat ? [t('twitch.said.one', { name: nameOf(seat), share })] : [];
		});
		return names.length ? t('twitch.said', { names: intl.list(names) }) : undefined;
	}
	function sayGuesses(now: Streamed): void {
		const line = choices.guesses && choices.when === 'end' && guessesLine(now);
		if (line) sayInChat(line).catch(failed);
	}
	/** The prediction settles even when the stream was ended before the game. */
	$effect(() => {
		if (!over) return;
		untrack(() => {
			prediction.settle(call.code ?? '', over.winner).catch(failed);
			const now = streamed;
			streamed = undefined;
			now?.panel?.show(undefined).catch(failed);
			if (!now || now.room !== call.code || now.stopped) return;
			sayGuesses(now);
			if (choices.marks && now.last) markMoment(t('twitch.mark.over')).catch(failed);
		});
	});

	onMount(() => {
		clearTimeout(leaving);
		const check = setInterval(() => twitch.check().catch(failed), CHECK_MS);
		const renew = setInterval(() => streamed?.panel?.renew().catch(failed), PANEL_RENEW_MS);
		return () => {
			clearInterval(check);
			clearInterval(renew);
			clearTimeout(timer);
			leaving = setTimeout(() => streamed?.panel?.show(undefined).catch(failed), LEFT_MS);
		};
	});
</script>

<svelte:window
	onpagehide={() => streamed?.panel?.leave()}
	onpageshow={(event) => event.persisted && returns++}
/>
