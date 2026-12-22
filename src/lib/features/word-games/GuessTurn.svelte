<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/**
	 * A caught player's one guess at the word, on each player's own device: they type it, and
	 * when it isn't the word letter for letter, those who may mark it say whether it was right.
	 */
	interface Props {
		/** Who was caught. */
		name: string;
		/** This device is theirs. */
		mine: boolean;
		/** What they said, once they have, and the word it was. */
		said?: string;
		word?: string;
		/** This device's player may mark it. */
		marks?: boolean;
		/** What the caught player is asked, and what everyone else reads meanwhile. */
		ask: string;
		meanwhile?: string;
		onguess: (word: string) => void;
		onmark?: (right: boolean) => void;
		testid: string;
	}

	let {
		name,
		mine,
		said,
		word,
		marks = false,
		ask,
		meanwhile,
		onguess,
		onmark,
		testid
	}: Props = $props();
	let typed = $state('');
</script>

{#if said !== undefined}
	<p class="who" data-testid="{testid}-guess">
		{t('word-games.guessed', { name, guess: said, word: word ?? '' })}
	</p>
	{#if marks}
		<div class="actions two">
			<Button onclick={() => onmark?.(false)}>{t('word-games.guessWrong')}</Button>
			<Button variant="accent" onclick={() => onmark?.(true)}>{t('word-games.guessRight')}</Button>
		</div>
	{/if}
{:else if mine}
	<p class="who">{ask}</p>
	<TextField
		label={t('word-games.yourGuess')}
		value={typed}
		maxlength={40}
		oninput={(v) => (typed = v)}
		testid="{testid}-my-guess"
	/>
	<div class="actions">
		<Button variant="accent" disabled={!typed.trim()} onclick={() => onguess(typed)}
			>{t('word-games.guess')}</Button
		>
	</div>
{:else}
	<p class="who">{meanwhile}</p>
{/if}
