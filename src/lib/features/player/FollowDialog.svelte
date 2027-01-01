<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Follow one player (plan M235): asked first, as they are the only one this spectator may
	 * follow in the game.
	 */
	interface Props {
		open: boolean;
		player: RoomPlayer;
		seat: PublicSeat;
		name: PlayerName;
		onFollow: () => void;
	}
	let { open = $bindable(), player, seat, name, onFollow }: Props = $props();

	const hash = $derived(player.view?.pictures?.[seat.seatId]);
	const picture = $derived(hash && roomImagePath(player.code, hash));

	function follow(): void {
		open = false;
		player.send({ type: 'follow', seatId: seat.seatId });
		onFollow();
	}
</script>

<!-- eslint-disable-next-line grim/names-as-badges -- the dialog's plain-text name; shown as a badge (heading) -->
<Dialog bind:open title={t('room.follow.title', { name })} description={t('room.follow.text')}>
	{#snippet heading()}{t('room.follow.follow')} <PlayerBadge {name} />{/snippet}
	<p class="who">
		<span class="face"
			><AvatarFace avatar={seat.avatar ?? 'initials'} {name} picture={picture || undefined} /></span
		>
		<span><PlayerBadge {name} /> {t('room.follow.allowed')}</span>
	</p>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={follow}
			disabled={player.status !== 'open'}
			confirmLabel={t('room.follow.follow')}
			confirmIcon="watchers"
		/>
	{/snippet}
</Dialog>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin: var(--space-3) 0 0;
	}
	.face {
		flex: none;
		width: calc(var(--tap-target) + var(--space-1));
		aspect-ratio: 1;
	}
</style>
