<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ScanFieldDialog from '#lib/features/friends/ScanFieldDialog.svelte';
	import {
		GROUP_CODE_LENGTH,
		MAX_GROUP_NAME,
		normaliseGroupCode,
		normaliseGroupName,
		readGroupLink
	} from './groups-protocol.ts';
	import { groups } from './groups.svelte.ts';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import AcceptRulesSheet from '#lib/features/join-rules/AcceptRulesSheet.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Starts a group by name, or asks to join one by its code (plans F6, M119), as Add friend
	 * asks by username: Enter commits, a refusal stays in the dialog, and the camera reads a
	 * group's QR code into the field. `ondone` gets the group's code once it is started. A group
	 * with rules answers with them: the Rules sheet takes the dialog's place, and the ask is sent
	 * again once they are accepted (Trevor, 2026-12-19).
	 */
	interface Props {
		open?: boolean;
		mode: 'new' | 'join';
		initial?: string;
		ondone?: (code: string) => void;
	}

	let { open = $bindable(false), mode, initial = '', ondone }: Props = $props();

	let value = $state('');
	let error = $state('');
	let busy = $state(false);
	const valid = $derived(mode === 'new' ? normaliseGroupName(value) : normaliseGroupCode(value));

	$effect(() => {
		if (open) {
			value = initial;
			error = '';
		}
	});

	/** A group's rules to accept before the ask is sent again. */
	let rulesOf = $state<{ code: string; name: string; rules: JoinRules }>();
	let accepting = $state(false);

	async function commit(): Promise<void> {
		if (!valid || busy) return;
		busy = true;
		error = '';
		try {
			const answer = mode === 'new' ? await groups.create(valid) : await groups.join(valid);
			if (answer.ok) {
				open = false;
				// A request waits in the list for its owner; a new group opens.
				if (mode === 'new') ondone?.(answer.code);
			} else if (answer.reason === 'rules' && answer.group) {
				rulesOf = { code: valid, ...answer.group };
				open = false;
				accepting = true;
			} else error = t(`groups.refused.${answer.reason}`);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	/** Accepted: the ask goes with the rules' time; rules changed since are shown again. */
	async function accept(at: number): Promise<void> {
		const asked = rulesOf;
		if (!asked || busy) return;
		busy = true;
		try {
			const answer = await groups.join(asked.code, at);
			if (answer.ok) accepting = false;
			else if (answer.reason === 'rules' && answer.group) {
				rulesOf = { code: asked.code, ...answer.group };
				toast(t('join-rules.changed'));
			} else {
				accepting = false;
				toast(t(`groups.refused.${answer.reason}`));
			}
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<ScanFieldDialog
	bind:open
	bind:value
	title={t(mode === 'new' ? 'groups.new' : 'groups.join')}
	label={t(mode === 'new' ? 'groups.name' : 'groups.code')}
	maxlength={mode === 'new' ? MAX_GROUP_NAME : GROUP_CODE_LENGTH + 2}
	valid={!!valid}
	{busy}
	{error}
	confirmLabel={t(mode === 'new' ? 'groups.create' : 'groups.askToJoin')}
	onConfirm={() => void commit()}
	read={mode === 'join' ? (text) => readGroupLink(text) ?? normaliseGroupCode(text) : undefined}
	notCode={t('groups.notGroupCode')}
/>

<AcceptRulesSheet
	bind:open={accepting}
	name={rulesOf?.name ?? ''}
	rules={rulesOf?.rules}
	ask
	{busy}
	onAccept={(rules) => rules && void accept(rules.at)}
/>
