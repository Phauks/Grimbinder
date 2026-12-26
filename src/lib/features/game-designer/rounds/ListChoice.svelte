<script lang="ts">
	import { wordSources } from '#lib/features/word-games/word-sources.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** The word list a game's setup starts with; none leaves it to the host's last choice. */
	interface Props {
		value: string | undefined;
		onChange: (list: string | undefined) => void;
	}
	let { value, onChange }: Props = $props();
</script>

<Select
	label={t('round-designer.list')}
	{value}
	options={wordSources.wordLists.map(({ id, name }) => ({ value: id, label: name }))}
	placeholder={t('common.none')}
	{onChange}
	onClear={() => onChange(undefined)}
	testid="round-list"
/>
