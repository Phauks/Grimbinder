<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { formatClock } from '#lib/core/rules/day/day-timer.ts';
	import { quietLeft } from '#lib/core/rules/day/quiet-start.ts';
	import type { QuietStart } from '#lib/core/data/parts/quiet-start.ts';
	import { stageTimer } from '#lib/core/sync/slow-stage.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import CallTownConfirm from '#lib/features/room/CallTownConfirm.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { hold } from '#lib/ui/hold.ts';
	import SlowTimerControls from './SlowTimerControls.svelte';
	import TimerControls from './TimerControls.svelte';
	import TimerSettings from './TimerSettings.svelte';
	import { liveDayTimer } from './day-timer.svelte.ts';
	import { WatchedTimer } from './watched-timer.svelte.ts';

	/**
	 * The day timer (Trevor, 2026-10-17): 30 seconds per living player (a setting since
	 * 2026-10-19), started by hand, counting down or up (a setting). At the target the device
	 * vibrates, plays the chosen sound and the clock turns red, held still (no flashing: Trevor,
	 * 2026-11-15).
	 *
	 * On the board it is the clock with Start/Pause and, at its front, Back to town (Trevor,
	 * 2026-11-02), which lights when the time is up; the clock reads Town once it is called.
	 * Tapping the clock opens the timer's controls (Trevor picked B, 2026-12-23): under it, with
	 * the board in view, or a short sheet on a phone, and their cog opens its settings. Holding
	 * the clock resets it to the time per living player (Trevor, 2026-10-19).
	 *
	 * In a slow game (plan M198) the room keeps the time: the clock shows the hours left of the
	 * day or night, there is nothing to start, and its controls move the end.
	 */
	interface Props {
		/** Living players, for the starting length and Reset. */
		alive: number;
		/**
		 * A spectator's board (Trevor, 2026-10-19): the clock is shown but nothing on it can
		 * be pressed, held or opened.
		 */
		readOnly?: boolean;
		/** Shown instead of this device's timer: the Storyteller's, on a spectator's board. */
		shown?: WatchedTimer;
		/**
		 * A quiet start to each day in play (M15b, `quietStart`: the Buddhist's veterans), counted
		 * down on the timer's top edge from its time used.
		 */
		quiet?: QuietStart;
		/**
		 * Back to town on the timer (plan U2). `can`: whenever the game isn't over and the board
		 * isn't a spectator's, whatever the timer shows (Trevor, 2026-11-02: "always available");
		 * otherwise drawn, disabled, so nothing moves. `called`: the rest of today is Town, which
		 * the clock then shows, as players' phones do.
		 */
		town: { can: boolean; called: boolean };
		/**
		 * Asks before the timer starts, which starts it once answered (the board's while it is
		 * still night: "Start the day?", Trevor 2026-11-16).
		 */
		beforeStart?: (start: () => void) => void;
	}

	let { alive, readOnly = false, shown, quiet, town, beforeStart }: Props = $props();

	/** This device's timer, which every button works; `shown` only shows. */
	const live = liveDayTimer;
	const stage = $derived(shown ? undefined : roomHost().phase.stage);
	const roomTimer = new WatchedTimer();
	$effect(() => {
		const next = stage && stageTimer(stage);
		untrack(() => roomTimer.set(next));
	});
	$effect(() => () => roomTimer.stop());
	const timer = $derived(shown ?? (stage ? roomTimer : live));
	const slow = $derived(!!stage || !!shown?.slow);
	$effect(() => live.follow(alive));
	const quietMs = $derived(quiet && !slow ? quietLeft(quiet, timer.elapsed) : 0);
	const quietText = $derived(
		quiet && quietMs > 0
			? {
					shown: t(`day.quiet.${quiet.players}`, { clock: formatClock(quietMs) }),
					label: t(`day.quietLabel.${quiet.players}`, { clock: formatClock(quietMs) })
				}
			: undefined
	);
	/** Town once it is called, until the timer is used again that day. */
	const clock = $derived(town.called && !slow && !live.usedSinceTown ? t('day.town') : timer.clock);

	const title = $derived(
		stage ? t(stage.kind === 'night' ? 'day.slow.night' : 'day.slow.day') : t('day.timer')
	);

	let pill = $state<HTMLElement>();
	let clockButton = $state<HTMLButtonElement>();
	/** Room for the controls beside the board, rather than a phone's sheet. */
	const roomy = new MediaQuery('min-width: 40rem', true);
	let controlsOpen = $state(false);
	let settingsOpen = $state(false);
	let townOpen = $state(false);
	let standInOpen = $state(false);
	/** Of the game this board shows; a slow game's settings are always its own. */
	const slowSettings = $derived(gameSettings.current.slow);
	function standInOff(): void {
		if (!slowSettings) return;
		const { days, nights } = slowSettings;
		gameSettings.set(gameSettings.gameId, { slow: { days, nights } });
	}

	function toggle() {
		if (timer.running || !beforeStart) live.toggle();
		else {
			beforeStart(() => live.toggle());
			if (!live.running) asking();
		}
	}
	/** A question needs an answer first, so the controls beside the board make way for it. */
	function asking() {
		if (roomy.current) controlsOpen = false;
	}
	/** One at a time: the settings take the controls' place. */
	function openSettings() {
		controlsOpen = false;
		settingsOpen = true;
	}
</script>

<div
	bind:this={pill}
	class="timer"
	role="group"
	aria-label={quietText ? `${t('day.timer')}, ${quietText.label}` : t('day.timer')}
	data-frame="key"
	data-testid="day-timer"
	data-running={timer.running ? '' : undefined}
	data-done={timer.done ? '' : undefined}
	data-slow={slow ? '' : undefined}
>
	<!-- Lit once the day's time is up; it never calls by itself (Trevor, 2026-10-27). -->
	<IconButton
		icon="callTown"
		label={t('room.callTown')}
		data-call-town=""
		data-testid="timer-call-town"
		data-lit={town.can && timer.done ? '' : undefined}
		disabled={readOnly || !town.can}
		onclick={() => (townOpen = true)}
	/>
	<button
		bind:this={clockButton}
		type="button"
		class="open"
		data-timer-open=""
		aria-label={t(slow ? 'day.slow.open' : 'day.timerOpen', { clock })}
		aria-haspopup="dialog"
		disabled={readOnly}
		onclick={() => (controlsOpen = !controlsOpen)}
		{@attach hold(() => !readOnly && !slow && live.reset(alive))}
	>
		<!-- On the timer's top edge, so it takes no height. -->
		{#if quietText}
			<span class="quiet" data-testid="timer-quiet" aria-hidden="true">{quietText.shown}</span>
		{/if}
		<span class="clock" role="timer" aria-live={timer.done ? 'assertive' : 'off'}>{clock}</span>
	</button>
	{#if !slow}<IconButton
			icon={timer.running ? 'timerPause' : 'timerStart'}
			label={timer.running ? t('day.timerPause') : t('day.timerStart')}
			data-timer-run=""
			disabled={readOnly || (!timer.running && !timer.startable)}
			onclick={toggle}
		/>{/if}
</div>

<CallTownConfirm bind:open={townOpen} />

<ConfirmDialog bind:open={standInOpen} title={t('slow.standInOff')} onConfirm={standInOff}>
	<p class="what">{t('slow.standInOff.what')}</p>
</ConfirmDialog>

{#snippet cog()}<IconButton
		icon="settings"
		label={t('day.timerSettings')}
		onclick={openSettings}
	/>{/snippet}

{#snippet controls()}{#if stage}<SlowTimerControls
			{stage}
			timer={roomTimer}
			canCallTown={town.can}
			onTown={() => {
				townOpen = true;
				asking();
			}}
			standIn={!!slowSettings?.standIn && !standInOpen}
			onStandInOff={() => {
				standInOpen = true;
				asking();
			}}
		/>{:else}<TimerControls
			{alive}
			{clock}
			quiet={quiet && (quietText ?? {})}
			canCallTown={town.can}
			onTown={() => {
				townOpen = true;
				asking();
			}}
			onToggle={toggle}
		/>{/if}{/snippet}

{#if roomy.current}
	<Popover
		bind:open={controlsOpen}
		{title}
		anchor={pill}
		opener={clockButton}
		placement="bottom-end"
		wide
		headActions={stage ? undefined : cog}>{@render controls()}</Popover
	>
{:else}
	<BottomSheet bind:open={controlsOpen} {title} actions={stage ? undefined : cog}
		>{@render controls()}</BottomSheet
	>
{/if}
<BottomSheet bind:open={settingsOpen} title={t('day.timerSettings')}
	><TimerSettings {alive} /></BottomSheet
>

<style>
	.what {
		margin: 0;
	}
	/* It looks like the toolbar's buttons: the same solid fill and edge, nothing showing
	   through (Trevor, 2026-10-23; GrimoireBoard.svelte gives them that fill). */
	.timer {
		position: relative;
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--button-edge);
		border-radius: var(--radius-full);
		background: var(--surface);
		/* Its own text colour, so the clock reads on its background inside any sheet. */
		color: var(--on-surface);
	}
	/* Fixed width in digits, so ticking never moves the buttons. The clock keeps clear of the
	   rounded edge (Trevor). */
	.clock {
		min-width: 4.5ch;
		padding-inline-start: var(--space-3);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		text-align: center;
	}
	/* Nothing after it to keep it off the rounded edge. */
	.timer[data-slow] .clock {
		padding-inline-end: var(--space-3);
		white-space: nowrap;
	}
	.open {
		align-self: stretch;
		min-width: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-full);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* The clock's button is only part of the timer, so the keyboard ring goes round the whole
	   timer and follows its pill shape, not round the clock alone (Trevor, 2026-10-18). */
	.open:focus-visible {
		outline: none;
	}
	.timer:has(> .open:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	/* Back to town opens the timer, set off from the rest by a line. */
	.timer :global([data-call-town]) {
		border-inline-end: 1px solid var(--button-edge);
		border-start-end-radius: 0;
		border-end-end-radius: 0;
	}
	/* Time's up: Back to town is the next step, in the accent colour (Trevor, 2026-11-01). */
	.timer :global([data-call-town][data-lit]) {
		background: var(--accent);
		color: var(--on-accent);
	}
	.timer > :global(*) {
		flex-shrink: 0;
	}
	/* Sits on the timer's top border, like a legend, so it takes no height. It stands out: a rule
	   in force for now. */
	.quiet {
		position: absolute;
		top: 0;
		left: 50%;
		padding: 0 var(--space-2);
		/* Matches the timer, so it reads as cut into the border. */
		background: var(--surface);
		color: var(--on-surface);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: 1;
		white-space: nowrap;
		transform: translate(-50%, -50%);
	}
	.timer[data-done] {
		border-color: var(--evil);
	}
	/* Time's up shows in red, held still: no flashing (Trevor, 2026-11-15: "annoying"). */
	.timer[data-done] .clock {
		color: var(--evil-text);
	}
</style>
