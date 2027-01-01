<script lang="ts" generics="L extends object, I extends WorkLayer<L>">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import type { LayerStack, WorkLayer } from './layer-stack.svelte.ts';

	/**
	 * A builder's layers, the top one first as they are drawn, with the + that adds one over the
	 * chosen layer and an eye that hides one while you work.
	 */
	interface Props {
		list: LayerStack<L, I>;
		/** What the + offers. */
		kinds: MenuEntry[];
		/** How a layer's row reads: its name, over the kind of layer it is. */
		look: (layer: L) => { name: string; kind: string; icon: IconSlot };
		/** What stops these layers from being saved. */
		limit?: string;
		/** Told when a layer is pressed, to open its settings where they aren't beside. */
		onopen?: () => void;
		testid: string;
	}
	let { list, kinds, look, limit = '', onopen, testid }: Props = $props();
	const id = $props.id();
</script>

<div class="head">
	<h2 id="{id}-layers">{t('layers.title')}</h2>
	<Menu label={t('layers.add')} icon="add" items={kinds} />
</div>
<!-- One reserved line, so going over a limit moves nothing. -->
<p class="limit" role="status">{limit}</p>
<ol aria-labelledby="{id}-layers" data-testid={testid}>
	{#each list.items.toReversed() as { key, layer, hidden } (key)}
		{@const { name, kind, icon } = look(layer)}
		<li class:chosen={list.chosen?.key === key} class:hidden>
			<button
				type="button"
				class="row"
				aria-pressed={list.chosen?.key === key}
				onclick={() => {
					list.choose(key);
					onopen?.();
				}}
			>
				<Icon name={icon} />
				<span class="names"
					><span class="name">{name}</span>{#if kind !== name}<small>{kind}</small>{/if}</span
				>
			</button>
			<IconButton
				icon={hidden ? 'hide' : 'show'}
				label={t(hidden ? 'layers.show' : 'layers.hide', { name })}
				onclick={() => list.toggle(key)}
			/>
		</li>
	{/each}
</ol>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
	.limit {
		min-height: 1.3em;
		margin: 0;
		color: var(--accent);
		font-size: 0.85rem;
	}
	ol {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		border: 0.06rem solid transparent;
		border-radius: var(--radius-sm);
	}
	li.chosen {
		border-color: var(--accent);
		background: var(--surface-selected);
	}
	li.hidden .row {
		opacity: 0.5;
	}
	.row {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: calc(1.15 * var(--tap-target));
		padding: 0 var(--space-2);
		border: 0;
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.names {
		display: grid;
		min-width: 0;
		line-height: calc(1.25 * var(--line-spacing));
	}
	.name {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	small {
		color: var(--on-surface-muted);
	}
</style>
