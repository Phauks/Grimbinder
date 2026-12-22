<script lang="ts">
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * What only the host's device does in a game of rounds on each player's own device: on
	 * without someone who has left while a round is played (kept in place, off when no one else
	 * is awaited), then the next round or a new game. The others wait for it.
	 */
	interface Props {
		room: PartyRoom<unknown, { seat: number }>;
		/** The round is over. */
		done: boolean;
		/** Someone has won the whole game, so there is no next round. */
		won?: boolean;
		testid: string;
	}

	let { room, done, won = false, testid }: Props = $props();
	const heldUp = $derived(room.waiting.some((seat) => seat !== room.mine?.seat));
</script>

{#if !done}
	{#if room.hosting}
		<Button
			variant="quiet"
			disabled={!heldUp}
			onclick={() => room.hostAct({ type: 'skip' })}
			data-testid="{testid}-go-on">{t('word-games.goOn')}</Button
		>
	{/if}
{:else if room.hosting}
	<div class="actions two">
		<Button icon="add" onclick={() => room.newGame()}>{t('word-games.newGame')}</Button>
		<Button variant="accent" disabled={won} onclick={() => room.hostAct({ type: 'next' })}
			>{t('word-games.nextRound')}</Button
		>
	</div>
{:else if !won}
	<p class="lead">{t('word-games.waitingRound')}</p>
{/if}
