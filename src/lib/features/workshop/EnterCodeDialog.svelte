<script lang="ts">
	import { BETA_CODE_LENGTH, BETA_CODE_LETTERS } from '#lib/core/workshop/workshop-share.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { enterBetaCode } from './workshop-api.ts';

	/** Enters an item's beta code, which opens the item and its beta versions here. */
	interface Props {
		open: boolean;
		id: string;
		/** The code worked and is kept on this device. */
		onEntered: () => void;
	}
	let { open = $bindable(), id, onEntered }: Props = $props();

	const LETTERS = new RegExp(`[${BETA_CODE_LETTERS}]`, 'i');
	const field = $props.id();
	let code = $state('');
	let busy = $state(false);
	let problem = $state('');

	async function enter() {
		if (busy || code.length < BETA_CODE_LENGTH) return;
		busy = true;
		problem = '';
		try {
			if (await enterBetaCode(id, code)) {
				open = false;
				onEntered();
			} else problem = t('workshop.beta.wrong');
		} catch (e) {
			problem = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('workshop.beta.enter')}>
	<div class="enter">
		<label for={field}>{t('workshop.beta.code')}</label>
		<CodeField
			id={field}
			bind:value={() => code, (typed) => (code = typed.toUpperCase())}
			length={BETA_CODE_LENGTH}
			group={4}
			allowed={LETTERS}
			inputmode="text"
			onenter={() => void enter()}
		/>
		<!-- Its line is always there, so a wrong code moves nothing. -->
		<p role="alert">{problem}</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void enter()}
			disabled={busy || code.length < BETA_CODE_LENGTH}
			confirmLabel={t('workshop.beta.get')}
		/>
	{/snippet}
</Dialog>

<style>
	.enter {
		display: grid;
		gap: var(--space-2);
	}
	label {
		color: var(--on-surface-muted);
	}
	p {
		margin: 0;
		min-height: 1.5em;
	}
</style>
