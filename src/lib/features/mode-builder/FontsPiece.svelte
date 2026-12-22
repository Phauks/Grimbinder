<script lang="ts">
	import MadeFontsFields from '#lib/features/fonts/MadeFontsFields.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTable from './BuilderTable.svelte';
	import type { PieceProps } from './designer-pieces.ts';

	/** The fonts a game of one's own shows in, chosen as a script's are (Trevor, 2026-12-22). */
	let { designer, section }: PieceProps = $props();
</script>

<BuilderTable path="fonts" testid="designer-fonts">
	{#snippet head()}{section.label}{/snippet}
	<div class="fields">
		<MadeFontsFields
			fonts={designer.fonts}
			title={designer.name || t('modes.builder.newGame')}
			characters={designer.cast}
			onChange={(fonts) => designer.set(['fonts'], Object.keys(fonts).length ? fonts : undefined)}
		/>
	</div>
</BuilderTable>

<style>
	/* The whole card, not one of its columns of settings. */
	.fields {
		grid-column: 1 / -1;
		min-width: 0;
	}
</style>
