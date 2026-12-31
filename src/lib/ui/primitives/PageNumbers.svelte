<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from './IconButton.svelte';
	import NumberSelect from './NumberSelect.svelte';
	import { pagePlaces } from './page-places.ts';

	/**
	 * The pages of a long list, for `Page`'s `foot` (Trevor, 2026-12-28, of Newer and Older under
	 * the posts: "would prefer better navigation, that didn't push up to the top when there was
	 * limited content"): any page in a press or two, as numbers or, where they don't fit, a
	 * drop-down. With one page it only says how many there are.
	 */
	interface Props {
		page: number;
		pages: number;
		/** How many a full page has. */
		size: number;
		/** How many there are on every page together. */
		count: number;
		/** The count in words, for a list of one page ("4 posts"). */
		all: string;
		onTurn: (page: number) => void;
	}
	let { page, pages, size, count, all, onTurn }: Props = $props();

	const range = $derived(
		pages > 1
			? t('common.rangeOf', {
					from: intl.number((page - 1) * size + 1),
					to: intl.number(Math.min(count, page * size)),
					count: intl.number(count)
				})
			: all
	);
</script>

<nav aria-label={t('common.pages')}>
	<div class="row" class:one={pages === 1}>
		<span class="range">{range}</span>
		{#if pages > 1}
			<div class="steps">
				<IconButton
					icon="back"
					label={t('common.previousPage')}
					disabled={page <= 1}
					onclick={() => onTurn(page - 1)}
				/>
				<div class="numbers">
					{#each pagePlaces(page, pages) as place, i (i)}
						{#if place === 'gap'}<span class="gap" aria-hidden="true">…</span>
						{:else}<button
								type="button"
								aria-label={t('common.page', { page: place })}
								aria-current={place === page ? 'page' : undefined}
								onclick={() => onTurn(place)}>{place}</button
							>{/if}
					{/each}
				</div>
				<div class="jump">
					<NumberSelect
						label={t('common.pages')}
						hideLabel
						value={page}
						min={1}
						max={pages}
						format={(n) => t('common.pageOf', { page: n, pages })}
						onchange={onTurn}
					/>
				</div>
				<IconButton
					icon="forward"
					label={t('common.nextPage')}
					disabled={page >= pages}
					onclick={() => onTurn(page + 1)}
				/>
			</div>
		{/if}
	</div>
</nav>

<style>
	nav {
		container: page-numbers / inline-size;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.range {
		font-size: 0.9rem;
		white-space: nowrap;
	}
	.steps,
	.numbers {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	button,
	.gap {
		min-width: var(--tap-target);
		text-align: center;
	}
	button {
		min-height: var(--tap-target);
		padding: 0 0.4em;
		border: 1px solid transparent; /* px-ok: a hairline */
		border-radius: var(--radius-md);
		background: none;
		color: var(--on-surface);
		font: inherit;
		font-variant-numeric: inherit;
		cursor: pointer;
	}
	button[aria-current] {
		border-color: var(--accent-edge);
		background: var(--surface-selected);
		color: var(--heading);
		font-weight: 700;
	}
	@media (hover: hover) and (pointer: fine) {
		button:hover {
			border-color: var(--border);
		}
	}
	.jump {
		display: none;
	}
	@container page-numbers (max-width: 40rem) {
		.numbers,
		.row:not(.one) .range {
			display: none;
		}
		.jump {
			display: block;
		}
		.steps {
			flex: 1;
			justify-content: space-between;
		}
	}
</style>
