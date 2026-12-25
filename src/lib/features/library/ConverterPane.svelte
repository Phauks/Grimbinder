<script lang="ts">
	import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import PairList from '#lib/features/converters/PairList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { wayThere } from '#lib/core/converters/convert-script.ts';
	import { converterGames } from './converter-items.ts';
	import FilePane from './FilePane.svelte';
	import { converterKey } from './library-items.ts';

	/** A converter in the Library's pane: its two games, how to use it and all its pairs. */
	interface Props {
		open?: boolean;
		converter: ConverterFile;
		inline: boolean;
	}

	let { open = $bindable(false), converter, inline }: Props = $props();
</script>

<FilePane
	bind:open
	{inline}
	file={converter}
	itemKey={converterKey(converter.id)}
	testid="library-converter"
	authorLabel={t('library.author')}
	text={() => JSON.stringify(converter)}
	publish={{ kind: 'converter', file: converter }}
	remove={{
		confirm: t('library.deleteItemConfirm', { name: converter.name }),
		onConfirm: () => libraryConverters.remove(converter.id)
	}}
>
	{#snippet facts()}
		<dt>{t('workshop.fact.game')}</dt>
		<dd>{converterGames(converter)}</dd>
	{/snippet}
	{#snippet controls()}
		<p>
			{t(converter.fromId ? 'converters.howBoth' : 'converters.how', {
				from: converter.from,
				game: converter.to.name
			})}
		</p>
	{/snippet}
	<PairList way={wayThere(converter)} />
</FilePane>

<style>
	p {
		margin: 0;
	}
</style>
