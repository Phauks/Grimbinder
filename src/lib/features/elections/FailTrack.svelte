<script lang="ts">
	import type { TableView } from '#lib/core/elections/game.ts';
	import { roleOf, type ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pictureOf } from './election-pictures.ts';

	/**
	 * The marker that counts failed votes in a row, on its way to the last place, and the warning
	 * that an elected role now wins.
	 */
	interface Props {
		rules: ElectionRules;
		table: Pick<TableView, 'enacted' | 'failed'>;
		/** One over another, in the middle of a phone's ring. */
		stacked?: boolean;
	}

	let { rules, table, stacked = false }: Props = $props();

	const limit = $derived(rules.election.failLimit);
	const elected = $derived(rules.election.policies?.electedWin);
	const warning = $derived(
		elected && (table.enacted[elected.card] ?? 0) >= elected.from
			? t('elections.electedWarn', {
					role: roleOf(rules, elected.role)?.one ?? elected.role,
					partner: rules.election.words.partner
				})
			: ''
	);
</script>

<div class="fails" class:stacked data-testid="election-fails">
	<span>{rules.election.words.failTrack}</span>
	<span
		class="places"
		role="img"
		aria-label={t('elections.count', {
			name: rules.election.words.failTrack,
			filled: table.failed,
			length: limit
		})}
	>
		{#each Array.from({ length: limit + 1 }, (_, i) => i) as i (i)}
			<span class="place" class:last={i === limit}
				>{#if i === Math.min(table.failed, limit)}<span class="marker"
						><img src={pictureOf(rules, 'failTrack')} alt="" /></span
					>{:else if i}{i}{/if}</span
			>
		{/each}
	</span>
	<!-- Kept in place while it has no effect, so nothing moves when it shows. -->
	{#if elected}<span class="warn">{warning}</span>{/if}
</div>

<style>
	.fails {
		--place: 1.7rem;

		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1) var(--space-3);
		/* Its words may be wider than the boards over it, which they never widen. */
		width: 0;
		min-width: 100%;
		min-height: 2rem;
		white-space: nowrap;
		font-size: 0.9rem;
		line-height: 1.15;
	}
	.stacked {
		--place: 1.25rem;

		flex-direction: column;
		width: auto;
		min-width: 0;
		white-space: normal;
		font-size: 0.75rem;
		text-align: center;
	}
	.places {
		display: flex;
		justify-content: center;
		gap: 0.1rem;
	}
	.place {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		width: var(--place);
		height: var(--place);
		border: 0.08rem dashed var(--on-surface-muted);
		border-radius: 50%;
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
	.last {
		border: 0.1rem solid var(--evil-text);
	}
	.marker {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		width: calc(var(--place) * 1.1);
		height: calc(var(--place) * 1.1);
		border-radius: 50%;
		background: var(--token-face);
		box-shadow: var(--piece-shadow);
	}
	img {
		width: 68%;
		height: 68%;
		object-fit: contain;
	}
	.warn {
		min-height: 1lh;
		color: var(--evil-text);
	}
</style>
