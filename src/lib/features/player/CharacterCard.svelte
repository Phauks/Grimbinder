<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import RoleFace from '#lib/features/room/RoleFace.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { followedName } from '#lib/features/room/followed-view.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BoardCard from './BoardCard.svelte';

	/**
	 * This player's own character, held to see, on their board as soon as the Storyteller shows
	 * characters (Trevor's pick, 2026-12-23: with only the status line changing, a player could
	 * miss the minute they have). Closed, the status line's Your character still opens it.
	 */
	interface Props extends Pick<ComponentProps<typeof BoardCard>, 'points' | 'board' | 'box'> {
		player: RoomPlayer;
		characterOf: (id: CharacterId | undefined) => Character | undefined;
		onClose: () => void;
	}

	let { player, points, board, characterOf, onClose, box = $bindable() }: Props = $props();

	const role = $derived(player.view?.role);
	/** Someone following the player sees it as theirs. */
	const name = $derived(followedName(player.view));
	const title = $derived(name ? t('room.role.theirs') : t('room.role.open'));
</script>

<BoardCard label={title} testid="character-card" {points} {board} {onClose} bind:box>
	{#snippet head()}<span class="title"
			>{#if name}<PlayerBadge {name} />{/if}
			{title}</span
		>{/snippet}
	<RoleFace
		{role}
		character={characterOf(role?.characterId)}
		onSeen={() => player.roleSeen()}
		small
	/>
</BoardCard>

<style>
	.title {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.1rem;
	}
</style>
