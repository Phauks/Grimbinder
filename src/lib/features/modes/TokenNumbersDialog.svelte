<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * What the numbers on a grimoire token mean, beside one of the game's own characters
	 * (Trevor, 2026-12-22, after a tester asked). Game info opens it.
	 */
	interface Props {
		open: boolean;
		/** The script's characters; the one with the most numbers is drawn. */
		characters: readonly Character[];
	}
	let { open = $bindable(), characters }: Props = $props();

	/** How many of the three numbers its token has, as CharacterToken decides them. */
	const numbers = (c: Character) =>
		Number(c.firstNightReminder !== undefined || c.firstNight !== undefined) +
		Number(c.otherNightReminder !== undefined || c.otherNight !== undefined) +
		Number(c.reminders.length > 0);
	const example = $derived(
		characters.reduce<Character | undefined>(
			(best, c) => (best && numbers(best) >= numbers(c) ? best : c),
			undefined
		)
	);
</script>

<Dialog bind:open title={t('modes.info.tokensTitle')}>
	<div class="legend" data-testid="token-numbers">
		{#if example}<CharacterToken
				character={example}
				size={96}
				showName
				nightNumbers={{ first: 3, other: 7 }}
			/>{/if}
		<dl>
			<dt>{t('modes.info.tokensLeft')}</dt>
			<dd>{t('modes.info.tokensFirst')}</dd>
			<dt>{t('modes.info.tokensRight')}</dt>
			<dd>{t('modes.info.tokensOther')}</dd>
			<dt>{t('modes.info.tokensTop')}</dt>
			<dd>{t('modes.info.tokensReminders')}</dd>
		</dl>
	</div>
</Dialog>

<style>
	.legend {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
	}
</style>
