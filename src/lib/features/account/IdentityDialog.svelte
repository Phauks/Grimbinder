<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import { accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import { CODE_LENGTH, normaliseCode } from '#lib/core/protocol/account/account-protocol.ts';
	import { identity } from './identity.svelte.ts';

	/**
	 * "Confirm it's you" (identity.svelte.ts): the password, or a code emailed to the account's own
	 * address, which goes out at once for an account with no password. Mounted once by the layout.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();
	let by = $state<'password' | 'code'>('password');
	let password = $state('');
	let code = $state('');
	let sent = $state(false);
	let previewCode = $state<string | undefined>(undefined);
	let error = $state('');
	let busy = $state(false);

	const id = $props.id();
	const hasPassword = $derived(account.user?.hasPassword === true);
	const ready = $derived(by === 'password' ? password !== '' : normaliseCode(code) !== undefined);

	$effect(() => {
		if (!open) return;
		password = '';
		code = '';
		sent = false;
		previewCode = undefined;
		error = '';
		by = hasPassword ? 'password' : 'code';
		if (!hasPassword) void send();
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

	const send = () =>
		run(async () => {
			by = 'code';
			const { preview } = await accountApi.startConfirm();
			sent = true;
			previewCode = preview?.code;
			code = '';
		});

	const confirm = () =>
		run(async () => {
			const typed = normaliseCode(code);
			if (by === 'password') await accountApi.confirm({ password });
			else if (typed) await accountApi.confirm({ code: typed });
			else return;
			identity.answer(true);
		});
</script>

<Dialog bind:open title={t('account.identity.title')}>
	<div class="ask">
		<p>{t('account.identity.why')}</p>
		<div class="field">
			{#if by === 'password'}
				<TextField
					plain
					label={t('account.signIn.password')}
					bind:value={password}
					type="password"
					autocomplete="current-password"
					enterkeyhint="go"
					disabled={busy}
					oncommit={() => void confirm()}
				/>
			{:else}
				<label for="{id}-code">
					{t('account.signIn.codeSentTo', { email: shownEmail(account.user?.email ?? '') })}
				</label>
				<CodeField
					id="{id}-code"
					bind:value={code}
					length={CODE_LENGTH}
					group={3}
					oneTimeCode
					clearLabel={t('account.signIn.clearCode')}
					oncomplete={() => void confirm()}
				/>
			{/if}
		</div>
		<div class="other">
			<Button variant="quiet" onclick={() => void send()} disabled={busy}
				>{t(sent ? 'account.signIn.resend' : 'account.signIn.emailCode')}</Button
			>
			{#if hasPassword}
				<Button
					variant="quiet"
					onclick={() => {
						by = 'password';
						error = '';
					}}
					disabled={busy || by === 'password'}>{t('account.signIn.usePassword')}</Button
				>
			{/if}
		</div>
		<!-- One place for the note and the error, always there, so neither moves the buttons. -->
		<p class="note" class:wrong={error !== ''} role="status" data-testid="identity-note">
			{#if error}
				{error}
			{:else if previewCode}
				{t('account.signIn.previewCode', { code: previewCode })}
			{:else if sent}
				{t('account.signIn.checkEmail')}
			{/if}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => identity.answer(false)}
			onConfirm={() => void confirm()}
			disabled={!ready || busy}
		/>
	{/snippet}
</Dialog>

<style>
	.ask {
		display: grid;
		gap: var(--space-3);
		font-family: var(--font-account);
	}
	p {
		margin: 0;
	}
	/* The same height for the password and the code, so switching moves nothing. */
	.field {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		min-block-size: 7.5rem;
		overflow-wrap: anywhere;
	}
	.other {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.note {
		min-height: 2lh;
		color: var(--on-surface-muted);
	}
	.wrong {
		color: var(--evil-text);
	}
</style>
