<script lang="ts">
	import {
		FAILS_IN,
		LIMIT_PERCENT,
		SLOW_MS,
		type LoadSettings
	} from '#lib/core/protocol/admin/load-protocol.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { saveLoadEmails } from './load-api.ts';

	/** When admins are emailed about the server's load; the same limits mark a number on the tab. */
	interface Props {
		open: boolean;
		settings: LoadSettings;
		onSaved: (settings: LoadSettings) => void;
	}
	let { open = $bindable(), settings, onSaved }: Props = $props();

	/** What is chosen here and not saved yet; opening the window starts from what is saved. */
	let changed = $state.raw<Partial<LoadSettings>>({});
	const draft = $derived({ ...settings, ...changed });
	let busy = $state(false);
	$effect(() => {
		if (open) changed = {};
	});

	const change = (what: Partial<LoadSettings>) => (changed = { ...changed, ...what });
	const choices = (values: readonly number[], say: (n: number) => string) =>
		values.map((n) => ({ value: String(n), label: say(n) }));
	const pick = <T extends number>(values: readonly T[], value: string) =>
		values.find((n) => String(n) === value);

	async function save() {
		busy = true;
		try {
			onSaved(await saveLoadEmails(draft));
			open = false;
		} catch {
			toast(t('server.load.emails.failed'), t('reports.sendFailedDetail'));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('server.load.emails')} description={t('server.load.emailsWhat')}>
	<div class="form">
		<Toggle
			label={t('server.load.emails.on')}
			checked={draft.on}
			disabled={busy}
			onChange={(on) => change({ on })}
		/>
		<Select
			label={t('server.load.emails.slow')}
			value={String(draft.slowMs)}
			disabled={busy || !draft.on}
			options={choices(SLOW_MS, (ms) => t('server.load.emails.overSeconds', { count: ms / 1000 }))}
			onChange={(value) => change({ slowMs: pick(SLOW_MS, value) ?? draft.slowMs })}
		/>
		<Select
			label={t('server.load.emails.fails')}
			value={String(draft.failsIn)}
			disabled={busy || !draft.on}
			options={choices(FAILS_IN, (n) => t('server.load.emails.overOneIn', { n: intl.number(n) }))}
			onChange={(value) => change({ failsIn: pick(FAILS_IN, value) ?? draft.failsIn })}
		/>
		<Select
			label={t('server.load.emails.limit')}
			value={String(draft.limitPercent)}
			disabled={busy || !draft.on}
			options={choices(LIMIT_PERCENT, (n) => t('server.load.emails.percent', { n }))}
			onChange={(value) =>
				change({ limitPercent: pick(LIMIT_PERCENT, value) ?? draft.limitPercent })}
		/>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={busy}
			confirmLabel={t('common.save')}
		/>
	</div>
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>
