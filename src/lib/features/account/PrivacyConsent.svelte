<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { privacyConsent, type PolicyAsk } from './privacy-consent.svelte.ts';

	let accepted = $state(false);

	// A new question starts unticked: accepting is always the user's own tap.
	$effect(() => {
		void privacyConsent.question;
		accepted = false;
	});

	/** The one last asked: the words stay as they are while the dialog closes. */
	let asked = $state<PolicyAsk>('signIn');
	$effect.pre(() => {
		if (privacyConsent.question) asked = privacyConsent.question.asked;
	});

	/**
	 * Open while there is a question. Closed any other way than Confirm (Cancel, Escape, ✕)
	 * counts as declining; Confirm answers first, so the later "no" finds nothing to answer.
	 */
	function isOpen(): boolean {
		return privacyConsent.question !== undefined;
	}
	function setOpen(value: boolean): void {
		if (!value) queueMicrotask(() => privacyConsent.answer(false));
	}
</script>

<!-- Before an account is made, when the policy changed since it was accepted, and before someone
     without an account joins a room (guest-terms.svelte.ts). -->
<ConfirmDialog
	bind:open={isOpen, setOpen}
	title={t(asked === 'guest' ? 'account.privacy.joinTitle' : 'account.privacy.title')}
	disabled={!accepted}
	onConfirm={() => privacyConsent.answer(true)}
>
	<p>{t(`account.privacy.${asked}`)}</p>
	<p>
		<a href={resolve('/terms')} target="_blank" rel="noopener">{t('account.privacy.readTerms')}</a>
	</p>
	<p>
		<a href={resolve('/privacy')} target="_blank" rel="noopener">{t('account.privacy.read')}</a>
	</p>
	<p>
		<a href={resolve('/ages')} target="_blank" rel="noopener">{t('shell.ages')}</a>
	</p>
	<Toggle
		label={t('account.privacy.accept', { age: AGES.account })}
		checked={accepted}
		onChange={(on) => (accepted = on)}
	/>
</ConfirmDialog>
