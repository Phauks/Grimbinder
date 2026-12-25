<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Puts someone out of the room, from their ⋯ in every people list (Trevor, 2026-12-24: "kick
	 * from room, etc, from players menu"), asking first: Remove from room, after which the room's
	 * code lets them back in, or Block (plan J37), after which it doesn't until they are unblocked.
	 */
	interface Props {
		/** Puts them out; `block` keeps them out. */
		onConfirm: (memberId: string, block: boolean) => void;
		/** What else happens to the game, after what happens to them. */
		note?: string;
	}
	let { onConfirm, note }: Props = $props();

	let open = $state(false);
	let who = $state.raw<{ id: string; name: string }>();
	let block = $state(false);

	/** Their ⋯ entries, a group of their own. */
	export function entries(id: string, name: string): MenuEntry[] {
		const ask = (blocking: boolean) => () => {
			who = { id, name };
			block = blocking;
			open = true;
		};
		return [
			{
				value: 'put-out',
				icon: 'signOut',
				label: t('room.players.putOut'),
				divider: true,
				onSelect: ask(false)
			},
			{ value: 'block', icon: 'block', label: t('room.players.remove'), onSelect: ask(true) }
		];
	}
</script>

<ConfirmDialog
	bind:open
	title={t(block ? 'room.players.removeConfirm' : 'room.players.putOutConfirm')}
	danger
	onConfirm={() => who && onConfirm(who.id, block)}
>
	{#if who}<PlayerBadge name={who.name} />{/if}
	<p>
		{t(block ? 'room.players.removeBody' : 'room.players.putOutBody')}
		{note}
	</p>
</ConfirmDialog>
