<script lang="ts">
	import type { MadeFonts } from '#lib/core/data/fonts.ts';
	import type { Character } from '#lib/core/data/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import MadeFontsFields from './MadeFontsFields.svelte';

	/** The fonts of something a person makes, opened from its row in a builder. */
	interface Props {
		open: boolean;
		fonts: MadeFonts;
		/** The made thing's name, set in its Titles font in the preview. */
		title: string;
		characters: readonly Character[];
		onChange: (fonts: MadeFonts) => void;
	}

	let { open = $bindable(), fonts, title, characters, onChange }: Props = $props();
</script>

<Dialog bind:open title={t('fonts.title')}>
	{#snippet headActions()}<IconButton
			icon="reset"
			label={t('fonts.reset')}
			disabled={!Object.keys(fonts).length}
			onclick={() => onChange({})}
		/>{/snippet}
	<MadeFontsFields {fonts} {title} {characters} {onChange} />
</Dialog>
