<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Over the clock of a vote, who can talk now, while the Storyteller keeps it to some
	 * (WhoCanTalk): the part of the nomination when it matters, and the players by name.
	 */
	interface Props {
		seats: readonly { seatId: SeatId; name: string }[];
	}
	let { seats }: Props = $props();
	const call = $derived(gameCallOf()?.main);
	const talking = $derived(call?.on && call.voiceOn ? call.moderation.talking : undefined);
	const players = $derived(
		talking?.seats.flatMap((id) => seats.find((s) => s.seatId === id) ?? []) ?? []
	);
</script>

{#if talking}
	<span
		class="talking"
		role="status"
		aria-label={t('nomination-vote.talk.now')}
		data-testid="talking-now"
	>
		{#if talking.part}{t(`nomination-vote.talk.part.${talking.part}`)}{/if}
		<Icon name="mic" weight="fill" />
		{#each players as { seatId, name } (seatId)}<PlayerBadge name={name as PlayerName} />{:else}{t(
				'nomination-vote.log.host'
			)}{/each}
	</span>
{/if}

<style>
	.talking {
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.2em 0.7em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--shadow);
		color: var(--on-surface);
		/* Small, as on a phone it lies over the reminders nearest the clock. */
		font-size: 0.875rem;
		font-weight: 600;
		white-space: nowrap;
	}
</style>
