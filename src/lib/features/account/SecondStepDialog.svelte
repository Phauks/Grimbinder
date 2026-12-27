<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { accountApi, AccountApiError } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import { adminCode } from './admin-code.svelte.ts';
	import {
		CODE_LENGTH,
		isCodeRequired,
		normaliseCode,
		type SecondStepKey
	} from '#lib/core/protocol/account/account-protocol.ts';
	import { secondStep, withIdentity } from './identity.svelte.ts';

	/**
	 * An admin's second step (worker/account/objects/second-step.ts): entering a code after
	 * signing in, or setting up an authenticator app, which ends with its backup codes; replacing
	 * one asks for a code of the app in use first, unless one was typed lately. Mounted
	 * once by the layout; `identity.svelte.ts` opens it.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	let step = $state<'enter' | 'scan' | 'codes'>('enter');
	let backup = $state(false);
	let code = $state('');
	let key = $state.raw<SecondStepKey | undefined>(undefined);
	let codes = $state.raw<string[]>([]);
	let error = $state('');
	let busy = $state(false);

	const id = $props.id();
	const typed = $derived(backup ? code.trim() : normaliseCode(code));

	let wasOpen = false;
	$effect(() => {
		if (open === wasOpen) return;
		wasOpen = open;
		code = '';
		error = '';
		backup = false;
		key = undefined;
		codes = [];
		step = account.secondStep === 'enter' || adminCode.needed() ? 'enter' : 'scan';
		if (open && step === 'scan') void start();
	});

	async function run(action: () => Promise<void>): Promise<void> {
		busy = true;
		error = '';
		try {
			await action();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const start = () =>
		run(async () => {
			try {
				key = await withIdentity(accountApi.startSecondStep);
				step = 'scan';
			} catch (e) {
				if (!(e instanceof AccountApiError) || !isCodeRequired(e.body)) throw e;
				step = 'enter';
			}
		});

	const confirm = () =>
		run(async () => {
			if (!typed) return;
			if (step === 'scan') {
				codes = (await withIdentity(() => accountApi.finishSecondStep(typed))).codes;
				step = 'codes';
				adminCode.taken();
				await account.refresh();
				return;
			}
			const replacing = account.secondStep === 'done';
			await accountApi.enterSecondStep(typed);
			adminCode.taken();
			if (replacing) {
				code = '';
				backup = false;
				await start();
				return;
			}
			await account.refresh();
			secondStep.answer(true);
		});

	const copy = (text: string, done: string) =>
		copyText(text, { copied: [done], failed: [t('account.step.copyFailed')] });
	const title = $derived(step === 'codes' ? t('account.step.codesTitle') : t('account.step.title'));
</script>

{#snippet codeField()}
	<label for="{id}-code">{t('account.step.code')}</label>
	<CodeField
		id="{id}-code"
		bind:value={code}
		length={CODE_LENGTH}
		group={3}
		oneTimeCode
		clearLabel={t('account.signIn.clearCode')}
		oncomplete={() => void confirm()}
	/>
{/snippet}

<Dialog bind:open {title}>
	<div class="step">
		{#if step === 'codes'}
			<p>{t('account.step.codesText')}</p>
			<ul data-testid="backup-codes">
				{#each codes as one (one)}<li>{one}</li>{/each}
			</ul>
			<div>
				<Button
					variant="quiet"
					icon="copy"
					onclick={() => void copy(codes.join('\n'), t('account.step.codesCopied'))}
					>{t('account.step.copyCodes')}</Button
				>
			</div>
		{:else if step === 'scan'}
			<p>{t('account.step.scan')}</p>
			<div class="qr" aria-busy={!key}>
				{#if key}<QrCode value={key.link} label={t('account.step.qr')} />{/if}
			</div>
			<div class="key">
				<code data-testid="second-step-key">{key?.key ?? ''}</code>
				<IconButton
					icon="copy"
					label={t('account.step.copyKey')}
					disabled={!key}
					onclick={() => key && void copy(key.key, t('account.step.keyCopied'))}
				/>
			</div>
			<div class="field scan">{@render codeField()}</div>
		{:else}
			<p>{t(backup ? 'account.step.enterBackup' : 'account.step.enterText')}</p>
			<div class="field">
				{#if backup}
					<TextField
						plain
						label={t('account.step.backupCode')}
						bind:value={code}
						autocomplete="off"
						maxlength={40}
						disabled={busy}
						oncommit={() => void confirm()}
					/>
				{:else}{@render codeField()}{/if}
			</div>
			<div>
				<Button
					variant="quiet"
					disabled={busy}
					onclick={() => {
						backup = !backup;
						code = '';
						error = '';
					}}>{t(backup ? 'account.step.useApp' : 'account.step.useBackup')}</Button
				>
			</div>
		{/if}
		{#if step !== 'codes'}
			<!-- Always there, so an error never moves the buttons. -->
			<p class="error" role="status" data-testid="second-step-error">{error}</p>
		{/if}
	</div>
	{#snippet actions()}
		{#if step === 'codes'}
			<Button variant="solid" onclick={() => secondStep.answer(true)}
				>{t('account.step.saved')}</Button
			>
		{:else}
			<ModalActions
				onCancel={() => secondStep.answer(false)}
				onConfirm={() => void confirm()}
				disabled={!typed || busy}
			/>
		{/if}
	{/snippet}
</Dialog>

<style>
	.step {
		display: grid;
		gap: var(--space-3);
		font-family: var(--font-account);
	}
	p,
	ul {
		margin: 0;
	}
	.qr {
		inline-size: min(100%, 10rem);
		aspect-ratio: 1;
		justify-self: center;
	}
	.key {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	code {
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
	.field {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		min-block-size: 5.5rem;
	}
	.scan {
		min-block-size: 0;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: var(--space-1) var(--space-3);
		padding: 0;
		list-style: none;
		font-family: var(--font-code);
	}
	.error {
		min-block-size: 2lh;
		color: var(--evil-text);
	}
</style>
