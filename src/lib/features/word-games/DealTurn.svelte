<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * While the cards are dealt, each player on their own device: how many have looked, and
	 * this player's word that they have.
	 */
	interface Props {
		looked: number;
		players: number;
		/** Whether this player has looked; left out on a device with no card. */
		seen?: boolean;
		onseen: () => void;
		testid: string;
	}

	let { looked, players, seen, onseen, testid }: Props = $props();
</script>

<p class="lead" data-testid="{testid}-seen">
	{t('word-games.haveLooked', { ready: looked, count: players })}
</p>
{#if seen !== undefined}
	<div class="actions">
		<Button variant="accent" disabled={seen} onclick={onseen}>{t('word-games.seenMine')}</Button>
	</div>
{/if}
