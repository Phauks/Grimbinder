<script lang="ts">
	import { dayLabel, nightLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { onDestroy, onMount } from 'svelte';
	import { boardNightSteps, tonight } from '#lib/core/rules/night/board-steps.ts';
	import { gameNightNumber } from '#lib/core/rules/game-phase.ts';
	import { narrateNight } from '#lib/core/rules/night/narration.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { Narrator } from './narrator.svelte.ts';

	/**
	 * The board of a game the app runs (Host: The app, Trevor 2026-12-17, mockup B): a screen
	 * for a device in the middle of the table. It reads each night step aloud and counts down
	 * while that step's players act, and never shows a character, so nobody can see who is who.
	 * Between nights, the day: Start the night reads the next one.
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
	const steps = $derived.by(() => {
		const data = officialData.current;
		return data ? narrateNight(boardNightSteps(game, open.characters, night, data)) : [];
	});

	function startNight() {
		daytime = false;
		narrator?.stop();
		narrator = new Narrator(steps);
		void narrator.start();
	}

	function startDay() {
		if (!open.run({ type: 'NewDay' }).ok) return;
		narrator = undefined;
		daytime = true;
	}

	onDestroy(() => narrator?.stop());

	const remaining = $derived(
		narrator?.step && narrator.part === 'act' ? narrator.left / narrator.step.seconds : 0
	);
</script>

<Page title={t('narrator.title')} hideTitle>
	<section
		class="narrator"
		data-testid="narrator"
		data-part={daytime ? 'day' : (narrator?.part ?? 'ready')}
		aria-live="polite"
	>
		<header>
			<h2>
				{daytime ? dayLabel(game.pastDays.length) : nightLabel(nightNumber)}
			</h2>
			<span class="count" class:hidden={!narrator || narrator.part === 'done'}>
				{t('narrator.step', {
					number: Math.min((narrator?.index ?? 0) + 1, steps.length),
					count: steps.length
				})}
			</span>
		</header>

		<p class="line" data-testid="narrator-line">
			{#if daytime}{t('narrator.dayLine')}
			{:else if !narrator}{t('narrator.ready')}
			{:else if narrator.part === 'done'}{t('narrator.nightOver')}
			{:else}{narrator.line}{/if}
		</p>

		<!-- Always in place, so nothing moves when the countdown starts (no reflow). -->
		<div
			class="ring"
			class:hidden={narrator?.part !== 'act'}
			role="timer"
			aria-label={t('narrator.left', { seconds: narrator?.left ?? 0 })}
			data-testid="narrator-timer"
		>
			<svg viewBox="0 0 100 100" aria-hidden="true">
				<circle cx="50" cy="50" r="44" class="track" />
				<circle
					cx="50"
					cy="50"
					r="44"
					class="fill"
					pathLength="100"
					stroke-dasharray="100"
					stroke-dashoffset={100 - remaining * 100}
				/>
			</svg>
			<span class="seconds">0:{String(narrator?.left ?? 0).padStart(2, '0')}</span>
		</div>

		<footer>
			{#if daytime}
				<Button variant="accent" icon="night" onclick={startNight}
					>{t('narrator.startNight')}</Button
				>
			{:else if !narrator}
				<Button variant="accent" icon="soundPlay" disabled={steps.length === 0} onclick={startNight}
					>{t('narrator.start')}</Button
				>
			{:else if narrator.part === 'done'}
				<Button variant="accent" icon="day" onclick={startDay}>{t('narrator.startDay')}</Button>
			{:else}
				{#if narrator.paused}
					<Button icon="soundResume" onclick={() => narrator?.resume()}
						>{t('narrator.resume')}</Button
					>
				{:else}
					<Button icon="soundPause" onclick={() => narrator?.pause()}>{t('narrator.pause')}</Button>
				{/if}
				<Button icon="forward" onclick={() => narrator?.skip()}>{t('narrator.skip')}</Button>
			{/if}
		</footer>
	</section>
</Page>

<style>
	.narrator {
		display: grid;
		grid-template-rows: auto 1fr auto auto;
		justify-items: center;
		align-items: center;
		gap: var(--space-3);
		min-height: 75dvh;
		text-align: center;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		width: 100%;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.6rem;
	}
	.count {
		color: var(--muted);
	}
	.hidden {
		visibility: hidden;
	}
	.line {
		max-width: 30em;
		margin: 0;
		font-family: var(--font-heading);
		font-size: clamp(1.4rem, 4vw, 2.2rem);
		line-height: calc(1.3 * var(--line-spacing));
	}
	.ring {
		position: relative;
		width: min(35vmin, 40%);
		aspect-ratio: 1;
	}
	.ring svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	circle {
		fill: none;
		stroke-width: 6;
	}
	.track {
		stroke: var(--border);
	}
	.fill {
		stroke: var(--accent);
		transition: stroke-dashoffset 1s linear;
	}
	.seconds {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-family: var(--font-heading);
		font-size: 2.5rem;
		font-variant-numeric: tabular-nums;
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}
</style>
