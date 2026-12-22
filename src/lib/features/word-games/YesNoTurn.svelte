<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A yes or no vote. On a player's own device it is their own vote, which stays as they
	 * cast it; on one phone it is what most of the table said.
	 */
	interface Props {
		question?: string;
		/** What this player said, once they have. */
		vote?: boolean;
		disabled?: boolean;
		onvote: (yes: boolean) => void;
	}

	let { question, vote, disabled = false, onvote }: Props = $props();
	const off = $derived(disabled || vote !== undefined);
</script>

{#if vote !== undefined}
	<p class="who" data-testid="my-vote">
		{t('word-games.youSaid', { vote: vote ? t('word-games.voteYes') : t('word-games.voteNo') })}
	</p>
{:else if question}
	<p class="who">{question}</p>
{/if}
<div class="actions two">
	<Button disabled={off} onclick={() => onvote(false)}>{t('word-games.voteNo')}</Button>
	<Button variant="accent" disabled={off} onclick={() => onvote(true)}
		>{t('word-games.voteYes')}</Button
	>
</div>
