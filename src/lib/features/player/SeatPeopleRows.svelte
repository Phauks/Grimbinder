<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import FollowerNames from '#lib/features/room/FollowerNames.svelte';
	import { followersIn } from '#lib/features/room/followed-view.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import TalkRow from '#lib/features/voice/talks/TalkRow.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import SeatSheetRow from './SeatSheetRow.svelte';

	/**
	 * What a seat's sheet on the player's Grim does with the person there: a private talk with
	 * them, and following (plan M235): who follows them, where a spectator starts to, and on a
	 * player's own seat whether spectators may. Each row only where the game and the room have it.
	 */
	interface Props {
		player: RoomPlayer | undefined;
		seat: PublicSeat | undefined;
		nameOf: (seat: PublicSeat) => PlayerName;
		/** Asked or followed: the sheet closes. */
		onsent: () => void;
	}
	let { player, seat, nameOf, onsent }: Props = $props();

	const view = $derived(player?.view);
	const own = $derived(!!seat && view?.me.seatId === seat.seatId);
	const followable = $derived(!!seat && !!view?.mayFollow?.includes(seat.seatId));
	let asking = $state(false);
	let choosing = $state(false);
</script>

<TalkRow seatId={seat?.seatId} {onsent} />
{#if player && seat && own && view?.followers !== undefined}
	<Toggle
		label={t('room.follow.allow')}
		checked={view.followers}
		fromRoom
		disabled={player.status !== 'open'}
		onChange={(on) => player.send({ type: 'followers', on })}
	/>
	<SeatSheetRow label={t('room.follow.label')} testid="followers-row">
		<span class="follow">
			<FollowerNames
				follows={view.follows}
				seatId={seat.seatId}
				onStop={(memberId) => player.send({ type: 'follower-stop', memberId })}
			/>
			<Button icon="settings" onclick={() => (choosing = true)}>{t('room.follow.choose')}</Button>
		</span>
	</SeatSheetRow>
	<LazyDialog
		load={() => import('#lib/features/room/FollowerChoices.svelte')}
		bind:open={choosing}
		{player}
	/>
{:else if player && seat && (followable || followersIn(view?.follows, seat.seatId).length)}
	<SeatSheetRow label={t('room.follow.label')} testid="follow-row">
		<span class="follow">
			<FollowerNames
				follows={view?.follows}
				seatId={seat.seatId}
				own={view?.me.memberId}
				onStop={() => player.send({ type: 'follow' })}
			/>
			{#if followable}<Button
					icon="watchers"
					disabled={player.status !== 'open'}
					onclick={() => (asking = true)}>{t('room.follow.follow')}</Button
				>{/if}
		</span>
	</SeatSheetRow>
	<LazyDialog
		load={() => import('./FollowDialog.svelte')}
		bind:open={asking}
		{player}
		{seat}
		name={nameOf(seat)}
		onFollow={onsent}
	/>
{/if}

<style>
	.follow {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
