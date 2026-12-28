<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { PolicyAsk } from './privacy-consent.svelte.ts';

	/** Accepting the Terms and Privacy policy: what they are, and a switch before Confirm. */
	interface Props {
		open?: boolean;
		asked: PolicyAsk;
		/** Only Cancel and Confirm close it. */
		mustAnswer?: boolean;
		/** One more link, after the pages to read. */
		more?: Snippet;
		onConfirm: () => void;
		onCancel?: () => void;
	}
	let { open = $bindable(false), asked, mustAnswer, more, onConfirm, onCancel }: Props = $props();

	let accepted = $state(false);
	// A new question starts unticked: accepting is always the user's own tap.
	$effect(() => {
		void open;
		accepted = false;
	});
</script>

<ConfirmDialog
	bind:open
	title={t(asked === 'guest' ? 'account.privacy.joinTitle' : 'account.privacy.title')}
	disabled={!accepted}
	{mustAnswer}
	{onConfirm}
	{onCancel}
>
	<p>{t(`account.privacy.${asked}`)}</p>
	<p>
		<a href={resolve('/terms')} target="_blank" rel="noopener">{t('account.privacy.readTerms')}</a>
	</p>
	<p>
		<a href={resolve('/privacy')} target="_blank" rel="noopener">{t('account.privacy.read')}</a>
	</p>
	<p>
		<a href={resolve('/age-requirements')} target="_blank" rel="noopener">{t('shell.ages')}</a>
	</p>
	{@render more?.()}
	<Toggle
		label={t('account.privacy.accept', { age: AGES.account })}
		checked={accepted}
		onChange={(on) => (accepted = on)}
	/>
</ConfirmDialog>
