<script lang="ts">
	import CreditNames from '#lib/features/credits/CreditNames.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { swipe } from '#lib/ui/swipe.ts';

	/** One of an item's pictures or icons at full size, with who made it. */
	interface Props {
		open: boolean;
		name: string;
		src: string | undefined;
		people: readonly { name: string; link?: string; user?: string }[];
		/** Goes to the picture before or after, where there are several. */
		onStep?: (by: -1 | 1) => void;
	}
	let { open = $bindable(), name, src, people, onStep }: Props = $props();

	/** The arrow keys go through the pictures while one is open. */
	function onKey(event: KeyboardEvent) {
		if (!open || !onStep) return;
		if (event.key === 'ArrowLeft') onStep(-1);
		else if (event.key === 'ArrowRight') onStep(1);
		else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={onKey} />

<Dialog bind:open size="max" title={name}>
	<figure>
		<div class="frame" class:swipes={onStep} {@attach swipe((by) => onStep?.(by))}>
			<img {src} alt={name} draggable="false" data-testid="workshop-picture-full" />
			{#if onStep}
				<span class="arrow before">
					<IconButton
						icon="back"
						label={t('workshop.pictures.previous')}
						onclick={() => onStep(-1)}
					/>
				</span>
				<span class="arrow after">
					<IconButton
						icon="forward"
						label={t('workshop.pictures.next')}
						onclick={() => onStep(1)}
					/>
				</span>
			{/if}
		</div>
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
	.frame {
		position: relative;
		min-height: 0;
	}
	.swipes {
		touch-action: pan-y pinch-zoom;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.arrow {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
	}
	.before {
		inset-inline-start: 0;
	}
	.after {
		inset-inline-end: 0;
	}
</style>
