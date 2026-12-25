<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ScanFieldDialog from '#lib/features/friends/ScanFieldDialog.svelte';
	import {
		GROUP_CODE_LENGTH,
		MAX_GROUP_NAME,
		normaliseGroupCode,
		normaliseGroupName,
		readGroupLink,
		type GroupPreview
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { groups } from './groups.svelte.ts';
	import AcceptRulesSheet from '#lib/features/join-rules/AcceptRulesSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Starts a group by name, renames one, or asks to join one by its code (plans F6, M119), as
	 * Add friend asks by username: Enter commits, a refusal stays in the dialog, and the camera
	 * reads a group's QR code into the field. `ondone` gets the group's code once it is started.
	 *
	 * Asking to join shows the group first, with its owner's username, so one named like
	 * another can be told apart (Trevor, 2026-12-24): in the Rules sheet when it has rules
	 * (Trevor, 2026-12-19), else in a confirmation.
	 */
	interface Props {
		open?: boolean;
		mode: 'new' | 'join' | 'rename';
		/** The code to join, or the name to change. */
		initial?: string;
		/** With `rename`: the group's code. */
		group?: string;
		ondone?: (code: string) => void;
	}

	let { open = $bindable(false), mode, initial = '', group, ondone }: Props = $props();

	let value = $state('');
	let error = $state('');
	let busy = $state(false);
	const valid = $derived(mode === 'join' ? normaliseGroupCode(value) : normaliseGroupName(value));

	$effect(() => {
		if (open) {
			value = initial;
			error = '';
		}
	});

	/** The group looked up, waiting to be asked to join. */
	let found = $state.raw<GroupPreview & { code: string }>();
	let confirming = $state(false);
	let accepting = $state(false);

	const owner = $derived(t('groups.ownedBy', { name: found?.owner ?? t('friends.noUsername') }));

	function show(next: GroupPreview & { code: string }): void {
		found = next;
		confirming = !next.rules;
		accepting = !!next.rules;
	}

	const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

	async function commit(): Promise<void> {
		if (!valid || busy) return;
		busy = true;
		error = '';
		try {
			if (mode === 'rename') {
				if (group) await groups.rename(group, valid);
				open = false;
			} else if (mode === 'new') {
				const answer = await groups.create(valid);
				if (!answer.ok) error = t(`groups.refused.${answer.reason}`);
				else {
					open = false;
					ondone?.(answer.code);
				}
			} else {
				const answer = await groups.preview(valid);
				if (!answer.ok) error = t(`groups.refused.${answer.reason}`);
				else {
					open = false;
					show({ code: valid, ...answer.group });
				}
			}
		} catch (e) {
			error = text(e);
		} finally {
			busy = false;
		}
	}

	/** The ask, with the accepted rules' time; rules changed since are shown again. */
	async function ask(accepted?: number): Promise<void> {
		const asked = found;
		if (!asked || busy) return;
		busy = true;
		try {
			const answer = await groups.join(asked.code, accepted);
			if (answer.ok) accepting = false;
			else if (answer.reason === 'rules' && answer.group) {
				show({ ...asked, ...answer.group });
				toast(t('join-rules.changed'));
			} else {
				accepting = false;
				toast(t(`groups.refused.${answer.reason}`));
			}
		} catch (e) {
			toast(t('friends.failed'), text(e));
		} finally {
			busy = false;
		}
	}
</script>

<ScanFieldDialog
	bind:open
	bind:value
	title={t(mode === 'new' ? 'groups.new' : mode === 'join' ? 'groups.join' : 'groups.rename')}
	label={t(mode === 'join' ? 'groups.code' : 'groups.name')}
	maxlength={mode === 'join' ? GROUP_CODE_LENGTH + 2 : MAX_GROUP_NAME}
	valid={!!valid}
	{busy}
	{error}
	confirmLabel={t(
		mode === 'new' ? 'groups.create' : mode === 'join' ? 'groups.next' : 'common.save'
	)}
	onConfirm={() => void commit()}
	read={mode === 'join' ? (text) => readGroupLink(text) ?? normaliseGroupCode(text) : undefined}
	notCode={t('groups.notGroupCode')}
/>

<ConfirmDialog
	bind:open={confirming}
	title={t('groups.confirmAsk.title', { name: found?.name ?? '' })}
	description={t('groups.confirmAsk.text', { owner, count: found?.members ?? 0 })}
	disabled={busy}
	onConfirm={() => void ask()}
/>

<AcceptRulesSheet
	bind:open={accepting}
	name={t('groups.nameAndOwner', { name: found?.name ?? '', owner })}
	rules={found?.rules}
	ask
	{busy}
	onAccept={(rules) => rules && void ask(rules.at)}
/>
