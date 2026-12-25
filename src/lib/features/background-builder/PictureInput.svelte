<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { layerPicture } from './layer-look.ts';

	/** Asks for a picture from the device, shrinks it and hands it over: `ask()` opens it. */
	let { onpick }: { onpick: (picture: string) => void } = $props();
	let input = $state<HTMLInputElement>();
	export const ask = () => input?.click();

	async function picked() {
		const file = input?.files?.[0];
		if (!file) return;
		try {
			onpick(await layerPicture(file));
		} catch {
			toast(t('settings.backgroundImageError'));
		}
		if (input) input.value = '';
	}
</script>

<input
	bind:this={input}
	type="file"
	accept="image/*"
	aria-label={t('background-builder.pictureFile')}
	hidden
	onchange={picked}
/>
