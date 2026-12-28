<script lang="ts" module>
	import type { ActRequest, AdminAction } from '#lib/core/protocol/admin/act-protocol.ts';
	import {
		MODERATOR_SUSPEND_DAYS,
		type ModeratorAct,
		type ModeratorAction
	} from '#lib/core/protocol/admin/moderator-protocol.ts';

	/** What to ask about: the action on its target, and what to call who it is about. */
	export interface Asked extends Pick<
		ActRequest,
		'account' | 'room' | 'post' | 'group' | 'item' | 'report'
	> {
		/** Pro is given in a sheet of its own (features/account/GiveProSheet.svelte), and a group's
		 * licenses taken back beside it. */
		action: Exclude<AdminAction, 'give-pro' | 'give-group' | 'take-group'> | ModeratorAction;
		/** The account's, game's or group's name; '' when there is none. */
		name: string;
		/** The report is about a message that is still there, so it can go too. */
		withMessage?: boolean;
	}
</script>

<script lang="ts">
	import { CODE_LENGTH } from '#lib/core/protocol/account/account-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { MAX_GROUP_NAME } from '#lib/core/protocol/groups/groups-protocol.ts';
	import { REPORT_RULES, type ReportRule } from '#lib/core/protocol/reports/report-rules.ts';
	import { adminCode, CodeRefused } from '#lib/features/account/admin-code.svelte.ts';
	import AdminCode from '#lib/features/account/AdminCode.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { act, moderate } from './act-api.ts';
	import {
		isDeletion,
		MAX_REASON,
		maybeAsked,
		needsNoReason,
		SUSPEND_DAYS,
		type ActReason,
		type SuspendDays
	} from '#lib/core/protocol/admin/act-protocol.ts';
	import { daysWords, doneWords, loggedAs } from './act-words.ts';

	/**
	 * What an admin or a moderator does about someone, the same from a report and from Accounts: which rule was
	 * broken and what happened, in words the person reads (the Dec 22 admin review). `onDone` runs
	 * once it is done.
	 */
	let { onDone, moderator = false }: { onDone: (asked: Asked) => void; moderator?: boolean } =
		$props();

	let asked = $state.raw<Asked>();
	let sheetOpen = $state(false);
	let confirmOpen = $state(false);
	let busy = $state(false);
	let days = $state<SuspendDays>(7);
	let rule = $state<ActReason>();
	let reason = $state('');
	let deleteMessage = $state(true);
	/** Whether it asks for a code of the second step, and the one typed. */
	let codeAsked = $state(false);
	let code = $state('');
	/** With `rename-group`: the name the group gets. */
	let newName = $state('');

	/** `said`: the rule the report named, chosen to start with. */
	export function ask(next: Asked, said?: ReportRule): void {
		asked = next;
		days = 7;
		rule = said;
		reason = '';
		deleteMessage = true;
		newName = next.name;
		code = '';
		codeAsked = isDeletion(next.action) && adminCode.needed();
		if (needsNoReason(next.action)) confirmOpen = true;
		else sheetOpen = true;
	}

	const action = $derived(asked?.action ?? 'nothing');
	const name = $derived(asked?.name || t('reports.noUsername'));
	const rules = $derived(
		[...(!moderator && maybeAsked(action) ? (['asked'] as const) : []), ...REPORT_RULES].map(
			(value) => ({
				value,
				label: t(value === 'asked' ? 'act.asked' : `reports.rule.${value}`)
			})
		)
	);
	const lengths = $derived(
		(moderator ? MODERATOR_SUSPEND_DAYS : SUSPEND_DAYS).map((each) => ({
			value: String(each),
			label: daysWords(each)
		}))
	);
	const renaming = $derived(action === 'rename-group');
	const named = $derived(!renaming || (!!newName.trim() && newName.trim() !== asked?.name));
	const coded = $derived(!codeAsked || code.length === CODE_LENGTH);
	const ready = $derived(
		!busy && named && coded && !!rule && (rule === 'asked' || reason.trim() !== '')
	);

	/** A moderator names only the report: the server knows who and what it is about. */
	function send({ action, account, room, post, group, item, report, withMessage }: Asked) {
		const how = {
			...(renaming ? { name: newName } : {}),
			...(needsNoReason(action) ? {} : { rule, reason }),
			...(action === 'suspend' ? { days } : {}),
			...(withMessage ? { deleteMessage } : {})
		};
		if (moderator) return moderate({ action, report, ...how } as ModeratorAct);
		if (action === 'send-to-admin') throw new Error('Only for moderators');
		return act(
			{ action, account, room, post, group, item, report, ...how },
			codeAsked ? code : undefined
		);
	}

	async function confirm() {
		const target = asked;
		if (!target) return;
		busy = true;
		try {
			const { emailed } = await send(target);
			sheetOpen = false;
			toast(
				doneWords({ action: loggedAs(action) }),
				emailed ? undefined : t('act.notEmailed', { name })
			);
			onDone(target);
		} catch (error) {
			if (error instanceof CodeRefused) {
				codeAsked = true;
				code = '';
			}
			toast(t('act.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
		}
	}
</script>

<BottomSheet bind:open={sheetOpen} title={t(`act.title.${action}`, { name })} wide>
	<div class="act" data-testid="admin-act">
		<p class="muted">{t(`act.what.${action}`)}</p>
		{#if action === 'suspend'}
			<ChoiceGroup
				label={t('act.for')}
				layout="joined"
				value={String(days)}
				options={lengths}
				onChange={(value) => (days = SUSPEND_DAYS.find((each) => String(each) === value) ?? null)}
			/>
		{/if}
		{#if renaming}
			<TextField label={t('act.newName')} maxlength={MAX_GROUP_NAME} bind:value={newName} />
		{/if}
		<Select
			label={t('act.rule')}
			value={rule}
			options={rules}
			placeholder={t('reports.rule.choose')}
			onChange={(value) => (rule = value)}
		/>
		<TextField
			label={t('act.reason')}
			multiline
			rows={3}
			maxlength={MAX_REASON}
			disabled={rule === 'asked'}
			bind:value={reason}
		/>
		<p class="muted">{t('act.reasonHelp')}</p>
		{#if asked?.withMessage}
			<Toggle
				label={t('act.deleteMessage')}
				checked={deleteMessage}
				onChange={(on) => (deleteMessage = on)}
			/>
		{/if}
		{#if codeAsked}<AdminCode bind:value={code} />{/if}
		<ModalActions
			onCancel={() => (sheetOpen = false)}
			onConfirm={() => void confirm()}
			disabled={!ready}
			danger={!renaming}
			confirmLabel={t(`act.button.${action}`)}
			confirmIcon={action === 'suspend' ? 'block' : renaming ? 'edit' : 'remove'}
		/>
	</div>
</BottomSheet>
<ConfirmDialog
	bind:open={confirmOpen}
	title={t(`act.title.${action}`, { name })}
	description={t(`act.what.${action}`)}
	disabled={busy}
	onConfirm={() => void confirm()}
/>

<style>
	.act {
		display: grid;
		gap: var(--space-3);
	}
	.muted {
		margin: 0;
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
</style>
