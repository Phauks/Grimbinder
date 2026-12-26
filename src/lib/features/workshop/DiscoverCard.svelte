<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import ItemCover from './ItemCover.svelte';
	import type LibrarySwitch from './LibrarySwitch.svelte';
	import { libraryVersion } from './workshop-library.svelte.ts';
	import { cardLine, kindIcon } from './workshop-text.ts';

	/**
	 * One item on Discover (plan M206): a card that opens its page, with the same + as Search's
	 * rows. `picture` has its cover over its name; `words` says what it does instead, for a rule or
	 * a mode, which has nothing to look at. Without an item it holds its place while the page loads.
	 */
	interface Props {
		item?: WorkshopItem;
		look?: 'picture' | 'words';
		library: LibrarySwitch | undefined;
	}
	let { item, look = 'picture', library }: Props = $props();
	const has = $derived(item !== undefined && libraryVersion(item.id) !== undefined);
</script>

<li class="card {look}" data-testid={item ? 'discover-card' : undefined}>
	{#if item}
		<a class="open" href={resolve('/workshop/[id]', { id: item.id })}>
			{#if look === 'picture'}
				<span class="top"><ItemCover {item} /></span>
				<span class="text">
					<span class="name">{item.name}</span>
					<span class="line">{cardLine(item)}</span>
				</span>
			{:else}
				<span class="text">
					<span class="line kind"
						><Icon name={kindIcon(item.kind)} />{t(`workshop.kind.${item.kind}`)}</span
					>
					<span class="name">{item.name}</span>
					<span class="about">{item.about.split('\n')[0]}</span>
				</span>
			{/if}
		</a>
		<span class="add">
			<IconButton
				icon={has ? 'check' : 'add'}
				label={t('workshop.hasItem', { name: item.name })}
				title={t(has ? 'workshop.removeItem' : 'workshop.download')}
				aria-pressed={has}
				disabled={library?.busy(item.id)}
				onclick={() => library?.toggle(item)}
			/>
		</span>
	{:else}
		<span class="open">
			{#if look === 'picture'}<span class="top"></span>{/if}
			<span class="text">
				{#if look === 'words'}<span class="line kind"><Placeholder width="40%" /></span>{/if}
				<span class="name"><Placeholder width="70%" /></span>
				{#if look === 'words'}<span class="about"></span>{:else}<span class="line"
						><Placeholder width="50%" /></span
					>{/if}
			</span>
		</span>
	{/if}
</li>

<style>
	.card {
		position: relative;
		display: grid;
		min-width: 0;
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	@media (hover: hover) and (pointer: fine) {
		.card:has(a.open:hover) {
			border-color: var(--heading);
		}
	}
	.open {
		display: grid;
		grid-template-rows: var(--cover-row, auto) auto;
		min-width: 0;
		color: var(--on-surface);
		text-decoration: none;
	}
	.words .open {
		grid-template-rows: 1fr;
	}
	/* The ring is drawn inside, since the card cuts off what leaves it. */
	.open:focus-visible {
		outline-offset: calc(-0.2 * var(--u));
		border-radius: var(--radius-md);
	}
	.top {
		display: block;
		aspect-ratio: var(--cover-shape, 16 / 9);
		min-height: 0;
	}
	.text {
		display: grid;
		align-content: center;
		min-width: 0;
		min-height: 3.6rem;
		/* Clear of the +. */
		padding: var(--space-2) var(--tap-target) var(--space-2) var(--space-3);
	}
	.words .text {
		align-content: start;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3) var(--space-3);
	}
	.name,
	.line {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		font-weight: 600;
	}
	.words .name {
		color: var(--heading);
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-height: calc(var(--tap-target) - var(--space-2));
		padding-inline-end: var(--tap-target);
	}
	.about {
		display: -webkit-box;
		overflow: hidden;
		/* Three lines, filled or not, so every card in a row is one height. */
		height: calc(3em * 1.4 * var(--line-spacing));
		font-size: 0.9rem;
		line-height: calc(1.4 * var(--line-spacing));
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.add {
		position: absolute;
		right: 0;
		bottom: calc((3.6rem - var(--tap-target)) / 2);
	}
	.words .add {
		top: 0;
		bottom: auto;
	}
</style>
