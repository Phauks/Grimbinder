<script lang="ts">
	import { LAYER_KINDS, LAYERS } from '#lib/core/backgrounds/layers.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import { LayerList } from './layer-list.svelte.ts';
	import { LAYER_ICONS } from './layer-look.ts';
	import PictureInput from './PictureInput.svelte';

	/**
	 * A background's layers, the top one first as they lie on the board, with the + that adds
	 * one over the chosen layer and an eye that hides one while you work.
	 */
	interface Props {
		list: LayerList;
		/** Told when a layer is pressed or added, to open its settings where they aren't beside. */
		onopen?: () => void;
	}
	let { list, onopen }: Props = $props();
	let pictures = $state<PictureInput>();

	const kinds = $derived<MenuEntry[]>(
		LAYER_KINDS.map((kind) => ({
			value: kind,
			label: LAYERS[kind].label,
			icon: LAYER_ICONS[kind],
			disabled: list.full(kind),
			onSelect: () => {
				if (kind === 'picture') pictures?.ask();
				else {
					list.add(kind);
					onopen?.();
				}
			}
		}))
	);
</script>

<div class="head">
	<h2 id="background-layers">{t('background-builder.layers')}</h2>
	<Menu label={t('background-builder.addLayer')} icon="add" items={kinds} />
</div>
<!-- One reserved line, so going over a limit moves nothing. -->
<p class="limit" role="status">
	{list.limit ? t(`background-builder.limit.${list.limit}`) : ''}
</p>
<ol aria-labelledby="background-layers" data-testid="background-layers">
	{#each list.items.toReversed() as { key, layer, hidden } (key)}
		{@const name = LayerList.nameOf(layer)}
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
				<Icon name={LAYER_ICONS[layer.kind]} />
				<span class="names"
					><span class="name">{name}</span><small>{LAYERS[layer.kind].label}</small></span
				>
			</button>
			<IconButton
				icon={hidden ? 'hide' : 'show'}
				label={t(hidden ? 'background-builder.show' : 'background-builder.hide', { name })}
				onclick={() => list.toggle(key)}
			/>
		</li>
	{/each}
</ol>
<PictureInput
	bind:this={pictures}
	onpick={(picture) => {
		list.add('picture', picture);
		onopen?.();
	}}
/>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		color: var(--heading);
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
