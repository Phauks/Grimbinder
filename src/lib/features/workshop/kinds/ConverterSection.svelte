<script lang="ts">
	import { readConverterFile, type ConverterFile } from '#lib/core/converters/converter-file.ts';
	import PairList from '#lib/features/converters/PairList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { wayThere } from '#lib/core/converters/convert-script.ts';
	import type { GameFile } from '#lib/core/modes/types.ts';
	import { parseGame } from '#lib/core/modes/validate.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A converter's pairs on its Workshop page, read from its newest file uncounted. */
	let { id, item, needs }: KindSectionProps = $props();

	let converter = $state.raw<ConverterFile | undefined>();
	$effect(() => {
		const itemId = id;
		converter = undefined;
		void (async () => {
			try {
				const read = readConverterFile((await fetchItemFile(itemId)).file);
				if (read.ok && itemId === id) converter = read.converter;
			} catch {
				// The pairs stay "None"; Download says what went wrong.
			}
		})();
	});

	/** Its games, so each character opens even before they're in the Library (Trevor, 2026-12-25). */
	let games = $state.raw<GameFile[]>([]);
	$effect(() => {
		const wanted = needs.filter((n) => n.kind === 'game').map((n) => n.id);
		const gameOf = async (game: string) => {
			try {
				const read = parseGame((await fetchItemFile(game)).file);
				return read.ok ? [read.game] : [];
			} catch {
				return []; // Its characters stay as names.
			}
		};
		void Promise.all(wanted.map(gameOf)).then((read) => (games = read.flat()));
	});
</script>

<PageSection title={t('converters.pairs')} count={item.count}>
	{#if converter}
		<PairList way={wayThere(converter)} {games} />
	{:else}
		<NoneState icon="convert" text={t('none.characters')} />
	{/if}
</PageSection>
