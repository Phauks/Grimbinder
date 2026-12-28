<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { MAX_POST_TEXT } from '#lib/core/forum/forum.ts';
	import { APPLY_KIND } from '#lib/core/protocol/reports/reports-protocol.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { requestHref } from '#lib/features/forum/forum-text.ts';
	import { reportOutbox } from '#lib/features/reports/outbox.svelte.ts';
	import NeedsUsername from '#lib/features/workshop/NeedsUsername.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { ADULT_ROLES, ROLES, roleName, type Role } from './roles.ts';

	/**
	 * Applying to help. It is sent as a private request (the reports store): only its writer and
	 * the admins read it, and they answer each other under it.
	 */
	let { open = $bindable(false), start }: { open?: boolean; start: Role } = $props();

	const HOURS = ['few', 'some', 'many'] as const;
	let role = $state<Role>('moderator');
	let about = $state('');
	let hours = $state<(typeof HOURS)[number]>('few');
	let busy = $state(false);
	/** Where it is now: its number once the server has it. */
	let sent = $state.raw<{ id: number } | { waiting: string }>();

	// Each opening is for the role pressed; what was written stays until it is sent.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			role = start;
			if (sent) about = '';
			sent = undefined;
		});
	});

	const id = $derived.by(() => {
		if (!sent) return undefined;
		if ('id' in sent) return sent.id;
		const { waiting } = sent;
		return reportOutbox.sent.find((each) => each.sendId === waiting)?.id;
	});
	const ready = $derived(!!account.user?.username && about.trim() !== '' && !busy);

	async function send() {
		if (!ready) return;
		busy = true;
		try {
			if (ADULT_ROLES.includes(role) && !(await ensureAdult('moderator'))) return;
			const result = await reportOutbox.send({
				kind: APPLY_KIND,
				title: t('contribute.sent.title', { role: roleName(role) }),
				body: t('contribute.sent.text', {
					hours: t(`contribute.hours.${hours}`),
					about: about.trim()
				})
			});
			if (result.status === 'refused') throw new Error(t('reports.sendFailedDetail'));
			sent = result.status === 'sent' ? { id: result.id } : { waiting: result.sendId };
		} catch (e) {
			toast(t('contribute.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	function show(request: number) {
		open = false;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- requestHref resolves it
		void goto(requestHref(request));
	}
</script>

<Dialog bind:open title={t('contribute.dialog')}>
	{#if sent}
		<p data-testid="apply-sent">
			{t(id === undefined ? 'reports.waiting' : 'forum.sentPrivate')}
		</p>
	{:else}
		<div class="form">
			<NeedsUsername signedOut={t('contribute.signIn')} unnamed={t('contribute.needsUsername')} />
			<Select
				label={t('contribute.role')}
				value={role}
				options={ROLES.map((value) => ({ value, label: roleName(value) }))}
				onChange={(value) => (role = value)}
			/>
			<TextField
				label={t('contribute.about')}
				bind:value={about}
				multiline
				rows={4}
				maxlength={MAX_POST_TEXT - 100}
			/>
			<Select
				label={t('contribute.hours')}
				value={hours}
				options={HOURS.map((value) => ({ value, label: t(`contribute.hours.${value}`) }))}
				onChange={(value) => (hours = value)}
			/>
			<p class="small">{t('forum.adminsAndYou')}</p>
		</div>
	{/if}
	{#snippet actions()}
		{#if sent}
			<Button onclick={() => (open = false)}>{t('common.close')}</Button>
			{#if id !== undefined}
				<Button variant="accent" icon="open" onclick={() => show(id)}
					>{t('forum.openRequest')}</Button
				>
			{/if}
		{:else}
			<ModalActions
				onCancel={() => (open = false)}
				onConfirm={() => void send()}
				disabled={!ready}
				confirmLabel={t('forum.send')}
			/>
		{/if}
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
	.small {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
