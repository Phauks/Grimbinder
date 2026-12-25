<script lang="ts">
	import { untrack } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
	import { playerNews, type PlayerFacts, type PlayerNews } from '#lib/core/sync/player-news.ts';
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import { dayLabel, nightLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { timeText } from '#lib/features/day/time-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { announce } from '#lib/ui/announce.svelte.ts';

	/**
	 * Tells a screen reader on a player's phone what the screen shows without words: who died,
	 * the next night or day, the timer starting and its time running out (core's `playerNews`).
	 * Nothing shows.
	 */
	interface Props {
		table?: PublicGameState;
		gameId?: string;
		mySeat?: SeatId;
	}
	let { table, gameId, mySeat }: Props = $props();

	const timer = $derived(dayTimers.parsePublicTimer(table?.timer));
	const running = $derived(!!timer && dayTimers.isRunning(timer));

	function words(news: PlayerNews): string {
		if (news.kind === 'phase') {
			const { phase } = news;
			if (phase.kind === 'setup') return t('day.setup');
			if (phase.kind === 'town') return t('day.town');
			return phase.kind === 'night' ? nightLabel(phase.number) : dayLabel(phase.number);
		}
		if (news.kind === 'timer')
			return timer?.showTime
				? t('room.news.timerTime', { time: timeText(timer, Date.now()) })
				: t('room.news.timer');
		if (news.seatId === mySeat) return t(`room.news.${news.kind}.you`);
		const who = news.playerName ?? t('common.seat', { number: news.seatNumber });
		// eslint-disable-next-line grim/names-as-badges -- only read out, never shown
		return t(`room.news.${news.kind}`, { who });
	}

	let before: PlayerFacts | undefined;
	$effect(() => {
		if (!table) return;
		const now: PlayerFacts = {
			gameId,
			phase: parsePlayersPhase(table.now),
			seats: table.seats,
			running
		};
		untrack(() => {
			const news = playerNews(before, now);
			before = now;
			if (news.length) announce(news.map((item) => `${words(item)}.`).join(' '));
		});
	});

	// Time running out, once: a pause, a longer day or the Storyteller's own end stops the wait.
	$effect(() => {
		if (!timer || !running || dayTimers.isOver(timer, Date.now())) return;
		const end = setTimeout(
			() => announce(t('room.news.timeUp')),
			dayTimers.remaining(timer, Date.now())
		);
		return () => clearTimeout(end);
	});
</script>
