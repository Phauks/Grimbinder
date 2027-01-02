<script lang="ts">
	import { gameFeatures } from '#lib/core/data/ruleset/features.ts';
	import { dayLabel, nightLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { boardNightSteps, tonight } from '#lib/core/rules/night/board-steps.ts';
	import { gameNightNumber, gamePhase, opensWithDay } from '#lib/core/rules/game-phase.ts';
	import { narrateNight } from '#lib/core/rules/night/narration.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { clock } from '#lib/features/room/time-left.svelte.ts';
	import type { Night } from '#lib/core/model/overrides.ts';
	import type { SeatId } from '#lib/core/model/types.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import TablePeople from '#lib/features/room/TablePeople.svelte';
	import { callFollowsPhase } from '#lib/features/voice/call-phase.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { unlockSound } from '#lib/features/sound/sound.ts';
	import { fetchNightLines, nightReady } from './night-lines.ts';
	import { Narrator } from './narrator.svelte.ts';
	import { recordedVoice } from './recorded-voice.ts';
	import { phoneVoice } from '#lib/ui/speech.ts';

	/**
	 * The board of a game the app runs (Host: The app, Trevor 2026-12-17, mockup B): a screen
	 * for a device in the middle of the table, on the one game screen (TableGameScreen), the
	 * players in a ring round the line being read. It reads each night step aloud and counts down
	 * while that step's players act, and never shows a character, so nobody can see who is who.
	 * Between nights, the day: a tap on a seat marks who died, or takes it back, and Start the
	 * night reads the next one.
	 *
	 * Bella reads it (recorded-voice.ts), from recordings fetched while the players get ready; a
	 * night that lacks one, as offline the first time, is read in the device's own voice.
	 */
	interface Props {
		open: OpenGame;
	}

	let { open }: Props = $props();

	onMount(() => void loadOfficialData());

	/** Nights read since the last New day: the night is over once its narrator is done. */
	let narrator = $state<Narrator>();
	/** The day is on: the night before it is over and Start the day was tapped. */
	let daytime = $state(false);

	const game = $derived(open.game);
	const night = $derived(tonight(game));
	/** Tonight's number (`gameNightNumber`): the next night, or today's where rounds open with a day. */
	const nightNumber = $derived(gameNightNumber(game));
	/** How long the game pauses between phrases, and lets players act. */
	const cadence = $derived(rulesetOf(game.script).narrator);
	const stepsOf = (which: Night) => {
		const data = officialData.current;
		return data ? narrateNight(boardNightSteps(game, open.characters, which, data), cadence) : [];
	};
	const steps = $derived(stepsOf(night));

	/** Start waits this long at most for Bella's lines, which the deal has usually fetched. */
	const VOICE_WAIT_MS = 6000;
	/** Tonight's lines are here, or won't be. */
	let voiceSettled = $state(false);
	$effect(() => {
		if (steps.length === 0) return;
		const timer = setTimeout(() => (voiceSettled = true), VOICE_WAIT_MS);
		// Then every later night's, so the rest of the game needs no internet.
		void fetchNightLines(steps).then(() => {
			voiceSettled = true;
			return fetchNightLines(untrack(() => stepsOf('other')));
		});
		return () => clearTimeout(timer);
	});

	function startNight() {
		daytime = false;
		narrator?.stop();
		// From the tap, so the device lets the page make a sound.
		unlockSound();
		narrator = new Narrator(steps, nightReady(steps) ? recordedVoice(cadence) : phoneVoice);
		void narrator.start();
	}

	function startDay() {
		if (!open.run({ type: 'NewDay' }).ok) return;
		narrator = undefined;
		daytime = true;
	}

	onDestroy(() => narrator?.stop());

	const phase = $derived(
		daytime ? 'day' : !narrator ? 'ready' : narrator.part === 'done' ? 'done' : 'night'
	);
	const status = $derived(
		phase === 'day'
			? dayLabel(game.pastDays.length)
			: phase === 'night'
				? `${nightLabel(nightNumber)} · ${t('narrator.step', {
						number: Math.min((narrator?.index ?? 0) + 1, steps.length),
						count: steps.length
					})}`
				: nightLabel(nightNumber)
	);
	// Players' phones and the room's call follow the night and the day, as from a Storyteller's
	// board: the night is on from Start until Start the day.
	$effect(() => {
		roomHost().phase.show(
			game.gameId,
			gamePhase(game.pastDays.length, {
				begun: !!narrator,
				nightUnderway: !!narrator,
				dayFirst: opensWithDay(game)
			})
		);
	});
	callFollowsPhase(() => !!narrator);

	/** Who is called after this step, as many as fit a line; none before the morning. */
	const next = $derived(
		(narrator?.steps ?? [])
			.slice((narrator?.index ?? 0) + 1)
			.flatMap((step) => step.name ?? [])
			.slice(0, 2)
			.join(', ')
	);

	function toggleDead(seatId: SeatId) {
		open.run({ type: 'SetDead', seatId, dead: !game.seats[seatId].dead });
	}
</script>

<TableGameScreen
	features={gameFeatures(rulesetOf(game.script))}
	testid="narrator"
	name={rulesetOf(game.script).name}
	{status}
	{phase}
	night={phase === 'night'}
	seats={game.seating.map((seatId) => ({
		seat: seatId,
		name: seatName(game, seatId),
		dead: game.seats[seatId].dead,
		...(daytime ? { picked: game.seats[seatId].dead } : {})
	}))}
	onseat={daytime ? (at) => toggleDead(game.seating[at]) : undefined}
>
	{#snippet people()}<TablePeople seating={game.seating} />{/snippet}

	{#snippet centre()}
		<p class="who line" data-testid="narrator-line" aria-live="polite">
			{#if daytime}{t('narrator.dayLine')}
			{:else if phase === 'done'}{t('narrator.nightOver')}
			{:else if narrator}{narrator.line}{/if}
		</p>
		<!-- Always in place, so nothing moves when the countdown starts (no reflow). -->
		<p
			class="seconds"
			class:hidden={narrator?.part !== 'act'}
			role="timer"
			aria-label={t('narrator.left', { seconds: narrator?.left ?? 0 })}
			data-testid="narrator-timer"
		>
			{clock((narrator?.left ?? 0) * 1000)}
		</p>
	{/snippet}

	{#snippet turn()}
		{#if phase === 'day'}
			<p class="lead">{t('narrator.whoDied')}</p>
			<div class="actions">
				<Button variant="accent" icon="night" onclick={startNight}
					>{t('narrator.startNight')}</Button
				>
			</div>
		{:else if !narrator}
			<p class="lead">{t('narrator.ready')}</p>
			<div class="actions">
				<Button
					variant="accent"
					icon="soundPlay"
					disabled={steps.length === 0 || !voiceSettled}
					onclick={startNight}>{t(voiceSettled ? 'narrator.start' : 'narrator.loading')}</Button
				>
			</div>
		{:else if phase === 'done'}
			<div class="actions">
				<Button variant="accent" icon="day" onclick={startDay}>{t('narrator.startDay')}</Button>
			</div>
		{:else}
			<p class="lead next">{next && t('narrator.next', { names: next })}</p>
			<div class="actions two">
				{#if narrator.paused}
					<Button icon="soundResume" onclick={() => narrator?.resume()}
						>{t('narrator.resume')}</Button
					>
				{:else}
					<Button icon="soundPause" onclick={() => narrator?.pause()}>{t('narrator.pause')}</Button>
				{/if}
				<Button icon="forward" onclick={() => narrator?.skip()}>{t('narrator.skip')}</Button>
			</div>
		{/if}
	{/snippet}
</TableGameScreen>

<style>
	.line {
		text-align: center;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.seconds {
		margin: 0;
		color: var(--heading);
		font-size: 3rem;
		font-variant-numeric: tabular-nums;
	}
	.hidden {
		visibility: hidden;
	}
	.next {
		min-height: 1lh;
	}
</style>
