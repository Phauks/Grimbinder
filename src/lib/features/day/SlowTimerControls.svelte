<script lang="ts">
	import { untrack } from 'svelte';
	import type { SlowStage } from '#lib/core/sync/slow-stage.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import RoomPushToggle from '#lib/features/room/RoomPushToggle.svelte';
	import { slowGamePush } from '#lib/features/room/call-town-push.svelte.ts';
	import { whenText } from '#lib/features/schedule/schedule-text.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TimerFace from './TimerFace.svelte';
	import type { WatchedTimer } from './watched-timer.svelte.ts';

	/**
	 * What the board's timer opens in a slow game (plan M198): the time left of the day or night,
	 * when it ends, and ways to end it later, sooner or now. The room keeps the time, so it ends
	 * with every device closed; going on to the next night or day stays the Storyteller's.
	 *
	 * A game whose players may choose someone to stand in for its Storyteller has a switch for it.
	 * It only goes off: players were told of it before they joined.
	 */
	interface Props {
		stage: SlowStage;
		timer: WatchedTimer;
		/** Whether Back to town can be called; disabled in its place when not. */
		canCallTown: boolean;
		onTown: () => void;
		/** Whether someone may be chosen to run the game while its Storyteller is away. */
		standIn: boolean;
		/** Asks before it is turned off. */
		onStandInOff: () => void;
	}

	let { stage, timer, canCallTown, onTown, standIn, onStandInOff }: Props = $props();
	/** Turned off here, the switch stays in its place until this closes. */
	const hasStandIn = untrack(() => standIn);

	const HOUR_MS = 3_600_000;

	/** Time added once it is up is all still to come. */
	function move(hours: number): void {
		const endsAt = Math.max(stage.endsAt, Date.now()) + hours * HOUR_MS;
		if (!roomHost().phase.endStageAt(endsAt)) toast(t('room.transfer.failed'));
	}
</script>

<div class="controls" data-testid="slow-timer-controls">
	<TimerFace
		clock={timer.clock}
		left={stage.kind === 'day' ? timer.left : undefined}
		done={timer.done}
	/>
	<!-- One line in either state, so nothing moves as the time runs out. -->
	<p>
		{timer.done ? t('day.slow.over') : t('day.slow.ends', { when: whenText(stage.endsAt) })}
	</p>
	<div class="row">
		<Button disabled={timer.done} onclick={() => move(-1)}>{t('day.slow.hourLess')}</Button>
		<Button onclick={() => move(1)}>{t('day.slow.hourMore')}</Button>
		<Button onclick={() => move(24)}>{t('day.slow.dayMore')}</Button>
		<Button disabled={timer.done} onclick={() => (roomHost().phase.askEnd = true)}
			>{t('day.slow.endNow')}</Button
		>
	</div>
	<Button variant="quiet" icon="callTown" disabled={!canCallTown} onclick={onTown}
		>{t('room.callTown')}</Button
	>
	<RoomPushToggle push={slowGamePush} label={t('slow.notify')} />
	{#if hasStandIn}<Toggle
			label={t('slow.standIn')}
			checked={standIn}
			disabled={!standIn}
			onChange={onStandInOff}
		/>{/if}
</div>

<style>
	.controls {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	p {
		margin: 0;
		text-align: center;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
</style>
