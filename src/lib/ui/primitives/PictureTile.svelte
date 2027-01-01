<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import IconButton from './IconButton.svelte';

	/**
	 * One picture's place in a form, 16:9 whether or not it holds one: press to add, or the
	 * picture with a button to take it out. The box is the same size both ways.
	 */
	let {
		src,
		name,
		tag,
		add,
		addText,
		removeLabel,
		disabled = false,
		onAdd,
		onRemove
	}: {
		src?: string;
		/** The picture's alt text. */
		name: string;
		/** A short note on the picture, such as that an admin is checking it. */
		tag?: string;
		/** The add button's label, and the word beside its icon. */
		add: string;
		addText: string;
		removeLabel: string;
		disabled?: boolean;
		onAdd: () => void;
		onRemove: () => void;
	} = $props();
</script>

<div class="tile" class:empty={!src}>
	{#if src}
		<img {src} alt={name} />
		{#if tag}<span class="tag">{tag}</span>{/if}
		<span class="remove">
			<IconButton icon="close" label={removeLabel} {disabled} onclick={onRemove} />
		</span>
	{:else}
		<button type="button" class="add" aria-label={add} {disabled} onclick={onAdd}
			><Icon name="add" /> {addText}</button
		>
	{/if}
</div>

<style>
	.tile {
		position: relative;
		aspect-ratio: 16 / 9;
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		overflow: hidden;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.tag {
		position: absolute;
		inset: auto auto 0.3rem 0.3rem;
		padding: 0 0.5em;
		border-radius: var(--radius-full);
		background: var(--accent);
		color: var(--on-accent);
		font-size: 0.8em;
	}
	.remove {
		position: absolute;
		inset: 0 0 auto auto;
		color: var(--on-artwork-ground);
	}
	.remove :global(svg) {
		box-sizing: content-box;
		padding: 0.2em;
		border-radius: 50%;
		background: var(--artwork-ground);
	}
	.empty {
		border-style: dashed;
		background: none;
	}
	.add {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
</style>
