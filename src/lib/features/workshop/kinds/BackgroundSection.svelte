<script lang="ts">
	import BackgroundCustomise from '#lib/features/board/BackgroundCustomise.svelte';
	import { choiceOf } from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import type { BackgroundView } from './background-view.svelte.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A background's preview on its page, and its layers to change before it is added. */
	let { view }: KindSectionProps = $props();
	const bg = $derived(view as BackgroundView);
</script>

<PageSection title={t('workshop.preview')}>
	<div class="backdrop" data-testid="background-preview">
		{#if bg.scene}
			<BoardBackdrop contained layers={bg.scene.layers} />
		{/if}
	</div>
	<BackgroundCustomise
		current={bg.scene && choiceOf({ name: bg.name, scene: bg.scene })}
		onSave={({ layers }) => (bg.scene = { kind: 'layers', layers })}
	/>
</PageSection>

<style>
	.backdrop {
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--radius-md);
		isolation: isolate;
		background: var(--surface-sunken, var(--surface));
	}
</style>
