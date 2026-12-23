<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { type Character, type PlayerName } from '#lib/core/data/index.ts';
	import type { SeatRole } from '#lib/core/sync/seat-roles.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import RoleFace from './RoleFace.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * One player's character, held to see (Trevor, 2026-10-26: "It becomes a hold to see"): on
	 * their phone, in the Storyteller's player view, and on the Storyteller's device for a player
	 * with no phone who comes to see theirs (Trevor, 2026-10-31).
	 */
	interface Props {
		open?: boolean;
		role?: SeatRole;
		/** The game's script characters, before the official ones. */
		characters?: readonly Character[];
		/** The player it is shown to, as the title, on a device that isn't theirs. */
		name?: PlayerName;
		/** The first hold of a role, to tell the Storyteller. */
		onSeen?: () => void;
	}

	let { open = $bindable(false), role, characters, name, onSeen }: Props = $props();

	const character = $derived.by(() => {
		const id = role?.characterId;
		if (!id) return undefined;
		return (
			characters?.find((c) => c.id === id) ??
			officialData.current?.characters.find((c) => c.id === id)
		);
	});
	// The role is taken back: its sheet closes with it.
	$effect(() => {
		if (!role) open = false;
	});
</script>

<!-- eslint-disable-next-line grim/names-as-badges -- the dialog's plain-text name; shown as a badge (heading) -->
<Dialog bind:open title={name ?? t('room.role.open')}>
	{#snippet heading()}{#if name}<PlayerBadge {name} />{:else}{t('room.role.open')}{/if}{/snippet}
	<RoleFace {role} {character} {onSeen} />
</Dialog>
