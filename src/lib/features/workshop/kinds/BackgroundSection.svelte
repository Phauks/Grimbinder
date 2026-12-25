<script lang="ts">
	import type { BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
	import { MOVING_BACKGROUNDS } from '#lib/core/backgrounds/moving.ts';
	import { STILL_BACKGROUNDS } from '#lib/core/backgrounds/still.ts';
	import BackgroundParams from '#lib/features/board/BackgroundParams.svelte';
	import { drawnScene } from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import type { BackgroundView } from './background-view.svelte.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A background's preview on its page, with a built-in scene's settings to change before downloading. */
	let { view }: KindSectionProps = $props();
	const bg = $derived(view as BackgroundView);
	const scene = $derived(bg.scene);
	const sceneSet = $derived(
		scene?.kind === 'moving'
			? MOVING_BACKGROUNDS[scene.id]
			: scene?.kind === 'preset'
				? STILL_BACKGROUNDS[scene.id]
				: undefined
	);
</script>

<PageSection title={t('workshop.preview')}>
	<div class="backdrop" data-testid="background-preview">
		{#if scene}
			<BoardBackdrop contained {...drawnScene(scene)} />
		{/if}
	</div>
	{#if scene && scene.kind !== 'layers' && sceneSet}
		{@const shown = scene}
		<BackgroundParams
			background={sceneSet}
			params={shown.params}
			onChange={(params) => (bg.scene = { ...shown, params } as BackgroundScene)}
		/>
	{/if}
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
