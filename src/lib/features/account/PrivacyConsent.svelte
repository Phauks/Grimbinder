<script lang="ts">
	import PolicyQuestion from './PolicyQuestion.svelte';
	import { privacyConsent, type PolicyAsk } from './privacy-consent.svelte.ts';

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
<PolicyQuestion bind:open={isOpen, setOpen} {asked} onConfirm={() => privacyConsent.answer(true)} />
