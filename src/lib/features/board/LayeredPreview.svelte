<script lang="ts">
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { SkyAsks } from '#lib/core/backgrounds/sky.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import PreviewCorner from '#lib/ui/layout/PreviewCorner.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import BoardBackdrop from './BoardBackdrop.svelte';

	/**
	 * A layered background in a preview's box. One with lightning or shooting stars has a button
	 * for each (Trevor, 2026-12-28), as they are otherwise a long wait apart.
	 */
	interface Props {
		layers: readonly Layer[];
		/** Its layers are being made on the builder (MovingBackdrop's `own`). */
		own?: boolean;
		/** As it looks at night. */
		night?: boolean;
	}

	let { layers, own = false, night }: Props = $props();

	const has = (kind: Layer['kind']) =>
		layers.some((l) => l.kind === kind && Number(l.params.perMinute) > 0);
	const lightning = $derived(has('lightning'));
	const meteors = $derived(has('meteors'));

	let asked = $state.raw<SkyAsks>({ lightning: 0, meteors: 0 });
	const ask = (kind: keyof SkyAsks) => (asked = { ...asked, [kind]: asked[kind] + 1 });
</script>

<BoardBackdrop contained {own} {layers} {night} {asked} />
{#if lightning || meteors}
	<PreviewCorner>
		{#if lightning}<IconButton
				outlined
				icon="layerLightning"
				label={t('common.lightning')}
				disabled={!animationsOn()}
				onclick={() => ask('lightning')}
			/>{/if}
		{#if meteors}<IconButton
				outlined
				icon="layerMeteors"
				label={t('common.shootingStar')}
				disabled={!animationsOn()}
				onclick={() => ask('meteors')}
			/>{/if}
	</PreviewCorner>
{/if}
