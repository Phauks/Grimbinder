<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { CreateAction } from './create-game.ts';

	/**
	 * The two ways to decide on a game, always in reach under New game (plan M272): the room votes,
	 * at the left, or this one is made, at the right.
	 */
	interface Props {
		/** Create game as New game gives it; none while it loads. */
		create: CreateAction | undefined;
		/** Opens the vote over this screen; without it, it is its own screen (/room-vote). */
		onRoomVote?: () => void;
	}
	let { create, onRoomVote }: Props = $props();
</script>

<!-- The vote opens this device's room if it has none (Trevor, 2026-10-23). -->
<div class="foot">
	<Button
		variant="quiet"
		icon="vote"
		href={onRoomVote ? undefined : resolve('/room-vote')}
		onclick={onRoomVote}
		data-testid="new-game-vote">{t('room.scriptVote.button')}</Button
	>
	<Button
		variant="accent"
		icon="grimoire"
		disabled={!create || create.disabled}
		onclick={() => create?.run()}
		data-testid="create-game">{t('modes.start')}</Button
	>
</div>

<style>
	.foot {
		flex: 1;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
