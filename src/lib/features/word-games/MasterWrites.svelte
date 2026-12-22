<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** The Question Master's category and word, for A Fake Artist Goes to New York. */
	interface Props {
		/** The button once a word is typed. */
		label: string;
		onwrite: (category: string, word: string) => void;
	}

	let { label, onwrite }: Props = $props();
	let category = $state('');
	let word = $state('');
</script>

<TextField
	label={t('word-games.category')}
	value={category}
	maxlength={40}
	oninput={(v) => (category = v)}
	testid="fake-artist-category"
/>
<TextField
	label={t('word-games.secretWord')}
	value={word}
	maxlength={40}
	oninput={(v) => (word = v)}
	testid="fake-artist-word"
/>
<div class="actions">
	<Button variant="accent" disabled={!word.trim()} onclick={() => onwrite(category, word)}
		>{label}</Button
	>
</div>
