<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** Every seat of a listed game in order: its player's name, or Open. */
	let { seats }: { seats: readonly (string | null)[] } = $props();
</script>

<ul class="seats">
	{#each seats as name, i (i)}
		<li class:open={name === null}>
			{#if name === null}{t('public-games.open')}{:else}<PlayerBadge
					name={name as PlayerName}
				/>{/if}
		</li>
	{/each}
</ul>

<style>
	.seats {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	li {
		display: inline-flex;
	}
	li.open {
		align-items: center;
		padding: 0 0.8em;
		border: 0.0625rem dashed var(--border);
		border-radius: var(--radius-full);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
