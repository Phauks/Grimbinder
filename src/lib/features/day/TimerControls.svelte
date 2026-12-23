<script lang="ts">
	import { DAY_TIMER_MINUTES_CHOICES, dayLeft } from '#lib/core/rules/day/day-timer.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DaySun from './DaySun.svelte';
	import { liveDayTimer as live } from './day-timer.svelte.ts';

	/**
	 * What the board's timer opens (Trevor picked B, 2026-12-23): the clock under its sun, what is
	 * pressed during a day, and the day's length, small enough to leave the board in view. The
	 * choices made once are behind the cog (`TimerSettings`).
	 */
	interface Props {
		/** Living players, for the length per player and Reset. */
		alive: number;
		/** What the clock reads: the time, or Town once it is called. */
		clock: string;
		/**
		 * A quiet start to the day (M15b): the time left of it, with its words. Its line is kept
		 * all day while the game has one, so nothing moves as it ends.
		 */
		quiet?: { shown?: string; label?: string };
		/** Whether Back to town can be called; disabled in its place when not. */
		canCallTown: boolean;
		onTown: () => void;
		/** Starts or pauses, through whatever the board asks first. */
		onToggle: () => void;
	}

	let { alive, clock, quiet, canCallTown, onTown, onToggle }: Props = $props();

	const length = $derived(gameSettings.current.timerMinutes);
	/** Time's up: Back to town is the next step, so it takes the accent (Trevor, 2026-11-01). */
	const townNext = $derived(canCallTown && live.done);
</script>

<div
	class="controls"
	role="group"
	aria-label={quiet?.label ? `${t('day.timer')}, ${quiet.label}` : t('day.timer')}
	data-testid="timer-controls"
	data-running={live.running ? '' : undefined}
	data-done={live.done ? '' : undefined}
>
	<!-- eslint-disable-next-line grim/dropdown-choice -- Trevor picked this pill, 2026-12-23 (option B) -->
	<ChoiceGroup
		label={t('day.timerMode')}
		hideLabel
		layout="joined"
		testid="timer-mode"
		value={preferences.current.timerMode}
		options={[
			{ value: 'down', label: t('day.timerModeDown') },
			{ value: 'up', label: t('day.timerModeUp') }
		]}
		onChange={(timerMode) => preferences.update({ timerMode })}
	/>
	<div class="face">
		<DaySun wide tall left={dayLeft(live.shared, live.now)} />
		<span class="clock" role="timer" aria-live={live.done ? 'assertive' : 'off'}>{clock}</span>
	</div>
	{#if quiet}<p class="quiet" data-testid="timer-quiet" aria-hidden="true">
			{quiet.shown ?? '\u00a0'}
		</p>{/if}
	<div class="run">
		<Button aria-label={t('day.timerLess')} onclick={() => live.adjust(-1)}
			>{t('day.timerLessShort')}</Button
		>
		<Button
			variant={townNext ? 'solid' : 'accent'}
			icon={live.running ? 'timerPause' : 'timerStart'}
			aria-label={live.running ? t('day.timerPause') : t('day.timerStart')}
			disabled={!live.running && !live.startable}
			onclick={onToggle}
			>{live.running ? t('day.timerPauseShort') : t('day.timerStartShort')}</Button
		>
		<Button aria-label={t('day.timerMore')} onclick={() => live.adjust(1)}
			>{t('day.timerMoreShort')}</Button
		>
	</div>
	<div class="ends">
		<!-- It never calls by itself (Trevor, 2026-10-27); it asks first. -->
		<Button
			variant={townNext ? 'accent' : 'quiet'}
			icon="callTown"
			data-lit={townNext ? '' : undefined}
			disabled={!canCallTown}
			onclick={onTown}>{t('room.callTown')}</Button
		>
		<Button
			variant="quiet"
			icon="reset"
			aria-label={t('day.timerReset')}
			disabled={live.untouched}
			onclick={() => live.reset(alive)}>{t('day.timerResetShort')}</Button
		>
	</div>
	<div class="length">
		<ChoiceGroup
			label={t('day.timerLengthShort')}
			layout="joined"
			testid="timer-length"
			value={String(length)}
			options={[0, ...DAY_TIMER_MINUTES_CHOICES].map((count) => ({
				value: String(count),
				label: count ? t('day.timerLengthMinutesShort', { count }) : t('day.timerLengthPerPlayer')
			}))}
			onChange={(value) => {
				gameSettings.set(gameSettings.gameId, { timerMinutes: Number(value) });
				live.relength(alive);
			}}
		/>
	</div>
</div>

<style>
	.controls {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	/* The clock stands on the horizon, under the sun's path. */
	.face {
		position: relative;
		display: grid;
		justify-items: center;
		aspect-ratio: 270 / 72;
	}
	.clock {
		position: absolute;
		bottom: 17%;
		font-size: 2.7rem;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 1;
		/* Reads over the sky the sun has crossed. */
		text-shadow: 0 0 0.3em var(--dialog-background, var(--surface));
	}
	/* Time's up shows in red, held still: no flashing (Trevor, 2026-11-15: "annoying"). */
	.controls[data-done] .clock {
		color: var(--evil-text);
	}
	.quiet {
		margin: 0;
		font-weight: 700;
		text-align: center;
	}
	.run,
	.ends {
		display: grid;
		gap: var(--space-2);
	}
	.run {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1fr);
	}
	.ends {
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
	}
	.length {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.length :global([data-scope='radio-group'][data-part='label']) {
		color: var(--heading);
	}
	/* Six on one line, on the narrowest phone too. */
	.length :global([data-scope='radio-group'][data-part='item']) {
		flex: 1 1 auto;
		padding-inline: var(--space-1);
		font-size: 0.85rem;
	}
</style>
