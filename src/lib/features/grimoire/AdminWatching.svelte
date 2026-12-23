<script lang="ts">
	import { adminWatches } from '#lib/features/room/admin-watching.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * An admin watching from Live games (Trevor, 2026-12-22), in the board's lower right corner,
	 * which is clear of the seats, the rule tokens and the timer.
	 */
	interface Props {
		roomCode?: string;
		/** Above the spectators' reminder, which has the corner. */
		raised?: boolean;
	}
	let { roomCode, raised = false }: Props = $props();
</script>

{#if adminWatches(roomCode)}<p
		class="admin"
		class:raised
		role="status"
		data-testid="board-admin-watching"
	>
		<Icon name="watchers" />{t('room.adminWatching')}
	</p>{/if}

<style>
	.admin {
		position: absolute;
		right: var(--edge-right, var(--space-1));
		bottom: calc(var(--edge-bottom, var(--space-1)) + var(--foot-room, 0rem));
		z-index: var(--z-above);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-md);
		background: var(--surface);
		font-size: 0.75rem;
		white-space: nowrap;
		pointer-events: none;
	}
	.admin.raised {
		bottom: calc(var(--edge-bottom, var(--space-1)) + 2.5rem);
	}
</style>
