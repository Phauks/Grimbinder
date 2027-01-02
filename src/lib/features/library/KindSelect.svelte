<script lang="ts" module>
	export type Place = 'files' | 'campaigns';
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { KindFilter } from './library-items.ts';

	/** Which kind of item the Library lists: at the top of its sidebar, over the list on a phone. */
	interface Props {
		kind: KindFilter;
		place: Place;
	}

	let { kind = $bindable(), place = $bindable() }: Props = $props();

	/**
	 * Kinds and Campaigns are one drop-down above the folders (Trevor, 2026-11-14: option A),
	 * so the sidebar stays short and the list keeps its room.
	 */
	const kindValue = $derived(place === 'campaigns' ? 'campaigns' : kind);
	function setKind(v: KindFilter | 'campaigns') {
		if (v === 'campaigns') place = 'campaigns';
		else {
			kind = v;
			place = 'files';
		}
	}

	const kinds: { value: KindFilter | 'campaigns'; label: string }[] = $derived([
		{ value: 'all', label: t('library.kind.all') },
		{ value: 'script', label: t('library.kind.scripts') },
		{ value: 'character', label: t('library.kind.characters') },
		{ value: 'collection', label: t('library.kind.collections') },
		{ value: 'bundle', label: t('library.kind.bundles') },
		{ value: 'game', label: t('library.kind.games') },
		{ value: 'mode', label: t('library.kind.modes') },
		{ value: 'rule', label: t('library.kind.rules') },
		{ value: 'art', label: t('library.kind.art') },
		{ value: 'achievements', label: t('library.kind.achievements') },
		{ value: 'laurel', label: t('library.kind.laurels') },
		{ value: 'motion', label: t('library.kind.motions') },
		{ value: 'info-tokens', label: t('library.kind.info-tokens') },
		{ value: 'theme', label: t('library.kind.themes') },
		{ value: 'clock', label: t('library.kind.clocks') },
		{ value: 'table', label: t('library.kind.tables') },
		{ value: 'dice', label: t('library.kind.dice') },
		{ value: 'sound', label: t('library.kind.sounds') },
		{ value: 'data', label: t('library.kind.data') },
		{ value: 'background', label: t('library.kind.backgrounds') },
		{ value: 'connector', label: t('library.kind.connectors') },
		{ value: 'converter', label: t('library.kind.converters') },
		// Each version of a living script (Trevor, 2026-10-18).
		{ value: 'campaigns', label: t('library.campaigns') }
	]);
</script>

<Select label={t('library.kinds')} hideLabel value={kindValue} options={kinds} onChange={setKind} />
