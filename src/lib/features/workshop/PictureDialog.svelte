<script lang="ts">
	import type { Credit } from '#lib/core/data/credits.ts';
	import CreditNames from '#lib/features/credits/CreditNames.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/** One of an item's pictures or icons at full size, with who made it. */
	interface Props {
		open: boolean;
		name: string;
		src: string | undefined;
		people: readonly Credit[];
	}
	let { open = $bindable(), name, src, people }: Props = $props();
</script>

<Dialog bind:open size="max" title={name}>
	<figure>
		<img {src} alt={name} data-testid="workshop-picture-full" />
		{#if people.length}
			<figcaption>
				{t('credits.by', { work: t('credits.work.art') })}
				<CreditNames {people} />
			</figcaption>
		{/if}
	</figure>
</Dialog>

<style>
	figure {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: var(--space-3);
		height: 100%;
		margin: 0;
		text-align: center;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: contain;
	}
</style>
