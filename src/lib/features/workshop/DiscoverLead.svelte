<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import ItemCover from './ItemCover.svelte';
	import type LibrarySwitch from './LibrarySwitch.svelte';
	import { libraryVersion } from './workshop-library.svelte.ts';

	/**
	 * The big card at the top of Discover (plan M206): an admin's newest pick, or the newest item
	 * in the Workshop when nothing is picked. Its room is the same while it loads.
	 */
	interface Props {
		item: WorkshopItem | undefined;
		picked: boolean;
		library: LibrarySwitch | undefined;
	}
	let { item, picked, library }: Props = $props();
	const has = $derived(item !== undefined && libraryVersion(item.id) !== undefined);
</script>

<article class="lead" data-testid="discover-lead" aria-busy={!item}>
	<span class="art"
		>{#if item}<ItemCover {item} live />{/if}</span
	>
	<div class="words">
		<span class="label"
			>{#if item}{t(picked ? 'workshop.discover.pick' : 'workshop.discover.new')}{:else}<Placeholder
					width="5rem"
				/>{/if}</span
		>
		<h2 class="sign-title">
			{#if item}{item.name}{:else}<Placeholder width="60%" />{/if}
		</h2>
		<p>
			{#if item}{item.about.split('\n')[0]}{:else}<Placeholder lines={3} />{/if}
		</p>
		<div class="acts">
			<Button
				variant="accent"
				icon={has ? 'check' : 'add'}
				aria-pressed={has}
				disabled={!item || library?.busy(item.id)}
				onclick={() => item && library?.toggle(item)}
				>{t(has ? 'workshop.inLibrary' : 'workshop.download')}</Button
			>
			{#if item}<Button variant="quiet" href={resolve('/workshop/[id]', { id: item.id })}
					>{t('workshop.discover.details')}</Button
				>{:else}<Button variant="quiet" disabled>{t('workshop.discover.details')}</Button>{/if}
		</div>
	</div>
</article>

<style>
	.lead {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.art {
		display: block;
		min-height: calc(18 * var(--u));
	}
	.words {
		display: grid;
		align-content: center;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-4);
	}
	.label {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-size: 1.6rem;
		overflow-wrap: anywhere;
	}
	p {
		display: -webkit-box;
		overflow: hidden;
		/* Five lines, filled or not, so the page under it stays where it is. */
		height: calc(5em * 1.5 * var(--line-spacing));
		margin: 0;
		line-height: calc(1.5 * var(--line-spacing));
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 5;
		line-clamp: 5;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	@media (max-width: 44rem) {
		.lead {
			grid-template-columns: minmax(0, 1fr);
		}
		.art {
			min-height: 0;
			height: calc(11 * var(--u));
		}
	}
</style>
