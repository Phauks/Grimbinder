<script lang="ts">
	import type { BetaCode, ShareChange } from '#lib/core/workshop/workshop-share.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import { betaLink, shownCode } from './beta-link.ts';

	/**
	 * An item's beta code, in its Share window (Trevor, 2026-12-22: "Beta access may be a code,
	 * not just a role"; mockups-13, option A): the code, a link that enters it, and a new one,
	 * which stops the old. Changing or stopping one in use asks first.
	 */
	interface Props {
		id: string;
		betaCode: BetaCode;
		busy: boolean;
		onChange: (change: ShareChange) => void;
	}
	let { id, betaCode, busy, onChange }: Props = $props();

	const code = $derived(betaCode.code);
	let asking = $state(false);
	let next = $state<'new' | 'off'>('new');

	function change(to: 'new' | 'off') {
		next = to;
		if (code) asking = true;
		else onChange({ code: to });
	}
</script>

<div class="beta" data-testid="workshop-beta-code">
	<ShareCode
		label={t('workshop.beta.code')}
		value={code ? shownCode(code) : undefined}
		testid="beta-code"
	/>
	<div class="buttons">
		<Button
			icon="copy"
			disabled={!code}
			onclick={() =>
				code &&
				void copyText(betaLink(id, code), {
					copied: [t('workshop.share.copied')],
					failed: [t('share.copyFailed')]
				})}>{t('workshop.share.copy')}</Button
		>
		<Button icon="refresh" disabled={busy} onclick={() => change('new')}
			>{t('workshop.beta.new')}</Button
		>
		<Button icon="close" disabled={busy || !code} onclick={() => change('off')}
			>{t('workshop.beta.stop')}</Button
		>
	</div>
	<p>
		{t('workshop.beta.note')}
		{t('workshop.beta.uses', { count: betaCode.uses })}
	</p>
</div>

<ConfirmDialog
	bind:open={asking}
	title={next === 'new' ? t('workshop.beta.newTitle') : t('workshop.beta.stopTitle')}
	description={t('workshop.beta.stopText')}
	danger
	onConfirm={() => onChange({ code: next })}
/>

<style>
	.beta {
		display: grid;
		gap: var(--space-2);
	}
	.buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.buttons > :global(:first-child) {
		grid-column: 1 / -1;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
