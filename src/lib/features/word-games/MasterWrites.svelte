<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** The category and word of the player who writes them, such as a Question Master. */
	interface Props {
		/** The button once a word is typed. */
		label: string;
		onwrite: (category: string, word: string) => void;
		testid: string;
	}

	let { label, onwrite, testid }: Props = $props();
	let category = $state('');
	let word = $state('');
</script>

<TextField
	label={t('word-games.category')}
	value={category}
	maxlength={40}
	oninput={(v) => (category = v)}
	testid="{testid}-category"
/>
<TextField
	label={t('word-games.secretWord')}
	value={word}
	maxlength={40}
	oninput={(v) => (word = v)}
	testid="{testid}-word"
/>
<div class="actions">
	<Button variant="accent" disabled={!word.trim()} onclick={() => onwrite(category, word)}
		>{label}</Button
	>
</div>
