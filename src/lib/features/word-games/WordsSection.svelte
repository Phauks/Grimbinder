<script lang="ts">
	import type { Snippet } from 'svelte';
	import { OWN_WORDS } from '#lib/core/word-games/table.ts';
	import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';

	/**
	 * Where a secret word game's words come from: one of the app's lists or the host's own
	 * (Trevor, 2026-12-17: "Our own lists, and typed words"). A game's own switches for its
	 * words go under the list.
	 */
	interface Props {
		list: string;
		ownWords: string[];
		/** The game's own rows under the word list. */
		children?: Snippet;
		/** The game's own word sources after the lists, such as a Question Master who writes it. */
		more?: readonly { value: string; label: string }[];
	}

	let { list = $bindable(), ownWords = $bindable(), children, more = [] }: Props = $props();

	const listOptions = $derived([
		...WORD_LISTS.map((l) => ({ value: l.id, label: l.name })),
		{ value: OWN_WORDS, label: t('word-games.ownWords') },
		...more
	]);
</script>

<PageSection title={t('word-games.words')}>
	<Select
		label={t('word-games.words')}
		hideLabel
		value={list}
		options={listOptions}
		onChange={(v) => (list = v)}
		testid="word-game-list"
	/>
	{@render children?.()}
	{#if list === OWN_WORDS}
		<TextListField
			label={t('word-games.ownWords')}
			values={ownWords}
			onChange={(v) => (ownWords = v)}
			rowLabel={(number) => t('word-games.word', { number })}
			removeLabel={(number) => t('word-games.removeWord', { number })}
			addLabel={t('word-games.addWord')}
			maxlength={40}
			testid="word-game-own-words"
		/>
	{/if}
</PageSection>
