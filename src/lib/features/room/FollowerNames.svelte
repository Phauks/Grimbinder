<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { FollowSeen } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { followersIn } from './followed-view.ts';

	/** Who follows the player in a seat (plan M235), by name; that player may send each away. */
	interface Props {
		follows: readonly FollowSeen[] | undefined;
		seatId: SeatId;
		onStop?: (memberId: string) => void;
		/** Only this one may be stopped here: a follower's own device's. */
		own?: string;
	}
	let { follows, seatId, onStop, own }: Props = $props();
	const names = $derived(
		followersIn(follows, seatId).map(({ follower, name }) => ({
			follower,
			name: (name ?? t('voice.chat.someone')) as PlayerName
		}))
	);
</script>

<span class="names" data-testid="follower-names"
	>{#each names as { follower, name } (follower)}<span class="one"
			><PlayerBadge {name} />{#if onStop && (!own || own === follower)}<Button
					variant="quiet"
					aria-label={t('room.follow.stopOne', { name })}
					onclick={() => onStop(follower)}>{t('room.follow.stop')}</Button
				>{/if}</span
		>{:else}<NoneState inline />{/each}</span
>

<style>
	.names,
	.one {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.names {
		flex-wrap: wrap;
	}
</style>
