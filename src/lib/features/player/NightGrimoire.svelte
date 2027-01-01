<script lang="ts">
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import SharedBoard from '#lib/features/room/SharedBoard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fitAboveBar } from '#lib/ui/fit-above-bar.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { tellSeen } from './night-seen.svelte.ts';

	/**
	 * The Grimoire in place of this player's own town, for a night step that looks at it (the Spy,
	 * the Widow; plan M161; Trevor, 2026-12-23, "A: Middle of the board"): as it was when the
	 * Storyteller gave it, until closed, with Notes and Script still beside it.
	 */
	interface Props {
		player: RoomPlayer;
		given: NonNullable<RoomPlayer['nightGrimoire']>;
	}

	let { player, given }: Props = $props();
	let height = $state(0);
	let ready = $state(false);
	let problem = $state<string>();
	tellSeen(() => (ready ? player : undefined));
</script>

<div
	class="turned"
	style:--turned="{height}px"
	bind:clientHeight={height}
	data-testid="night-grimoire"
	{@attach fitAboveBar}
>
	<SharedBoard
		shared={given.grimoire}
		room={player.code}
		toolbar={false}
		showing
		boxHeight={height || undefined}
		onReady={(on) => (ready = on)}
		onProblem={(p) => (problem = p)}
	/>
	{#if problem}<p role="alert">{problem}</p>{/if}
	<div class="head">
		<h2>{t('player.nightGrimoire')}</h2>
		<IconButton
			icon="close"
			label={t('common.close')}
			outlined
			disabled={!!player.view?.following}
			onclick={() => player.send({ type: 'night-close', id: given.id })}
		/>
	</div>
</div>

<style>
	.turned {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		height: calc(var(--panel-room, var(--fit-height, 75dvh)) - var(--under-board, 0rem));
		border-radius: var(--radius-md);
	}
	.turned :global(.grimoire) {
		height: var(--turned);
	}
	p {
		padding: calc(2 * var(--tap-target)) var(--space-4) 0;
	}
	.head {
		position: absolute;
		inset: var(--space-2) var(--space-2) auto var(--space-3);
		z-index: var(--z-overlay);
		display: flex;
		align-items: center;
		justify-content: space-between;
		pointer-events: none;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.25rem;
	}
	.head :global(button) {
		pointer-events: auto;
	}
</style>
