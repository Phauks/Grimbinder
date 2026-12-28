<script lang="ts">
	import { MAX_CREDITS_NAME } from '#lib/core/payments/support.ts';
	import { payments } from '#lib/features/plans/payments-client.ts';
	import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { supportStatus } from './support-status.svelte.ts';

	/**
	 * The name a Supporter shows on the Credits page (plan M196): none until they type one, never
	 * their username by itself, and gone as soon as they clear it.
	 */
	const status = $derived(supportStatus.current);
	let open = $state(false);
	let text = $state('');
	let busy = $state(false);
	const saved = $derived(status?.name ?? '');

	$effect(() => {
		if (open) text = saved;
	});

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const name = text.trim();
		if (busy || name === saved || !stoppedWords.allow(name)) return;
		busy = true;
		try {
			supportStatus.current = await payments.setCreditsName(name || null);
			open = false;
		} catch (e) {
			toast(t('support.name.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<SettingRow label={t('support.name')} description={t('support.name.who')}>
	{#snippet control(labelId)}
		<span class="value">
			<span class="text" data-testid="credits-name">{saved || t('common.none')}</span>
			<IconButton
				icon="edit"
				label={t('support.name.edit')}
				aria-haspopup="dialog"
				aria-describedby={labelId}
				disabled={!status || !(status.supports || saved)}
				onclick={() => (open = true)}
			/>
		</span>
	{/snippet}
</SettingRow>

<Dialog bind:open title={t('support.name')}>
	<form onsubmit={save}>
		<TextField label={t('support.name.field')} bind:value={text} maxlength={MAX_CREDITS_NAME} />
		<p>{t('support.name.about')}</p>
		<!-- One put on beside no name moves up beside the one typed here. -->
		{#if status?.picture}<p>{t('support.name.picture')}</p>{/if}
		<ModalActions
			onCancel={() => (open = false)}
			submit
			disabled={busy || text.trim() === saved}
			confirmLabel={saved && !text.trim() ? t('support.name.remove') : t('support.name.show')}
		/>
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.value {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}
	/* A long name ends in "…" rather than growing the row. */
	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
