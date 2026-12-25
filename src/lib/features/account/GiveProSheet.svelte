<script lang="ts">
	import { GIVEN_DAYS, MAX_GROUP_LICENSES, type GivenDays } from '#lib/core/payments/given-plan.ts';
	import { act, loadGroups } from '#lib/features/admin/act-api.ts';
	import type { AdminGroup } from '#lib/core/protocol/admin/admin-groups-protocol.ts';
	import {
		formatGroupCode,
		normaliseGroupCode,
		readGroupLink
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { MAX_REASON } from '#lib/core/protocol/admin/act-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilterOptions from '#lib/ui/table/FilterOptions.svelte';
	import type { AdminAccount } from '#lib/core/protocol/account/admin-accounts-protocol.ts';

	/**
	 * Gives Pro free to the people an admin ticks (core/payments/given-plan.ts), or a number of
	 * licenses to a player group, whose owner hands them out (Trevor, 2026-12-24). What it thanks
	 * people for is also what lists them together, so choosing words already used adds them.
	 */
	interface Props {
		accounts: readonly AdminAccount[];
		/** What people were thanked for before. */
		reasons: readonly string[];
		/** Runs once anyone was given it. */
		onDone: () => void;
	}
	let { accounts, reasons, onDone }: Props = $props();

	let open = $state(false);
	let busy = $state(false);
	let search = $state('');
	let chosen = $state<string[]>([]);
	/** `keep`: a group's licenses go on until the day they had. */
	let days = $state<GivenDays | 'keep'>(null);
	let reason = $state('');
	let to = $state<'people' | 'group'>('people');
	let codeText = $state('');
	/** The group with the code typed; null when no group has it, undefined until that is known. */
	let group = $state.raw<AdminGroup | null>();
	let count = $state(1);

	export function ask(start: { people?: string[]; reason?: string; group?: AdminGroup } = {}) {
		to = start.group ? 'group' : 'people';
		chosen = start.people ?? [];
		reason = start.reason ?? '';
		days = null;
		codeText = start.group ? formatGroupCode(start.group.code) : '';
		found(start.group);
		search = '';
		open = true;
	}

	const nameOf = ({ username, email }: AdminAccount) =>
		username ? t('account.admin.person', { username, email }) : email;
	// Those ticked stay listed whatever is typed, so none is given Pro out of sight.
	const listed = $derived(
		accounts.filter(
			(each) =>
				chosen.includes(each.id) || nameOf(each).toLowerCase().includes(search.trim().toLowerCase())
		)
	);
	const held = $derived(to === 'group' ? group?.licenses : undefined);
	const lengths = $derived([
		...(held ? [{ value: 'keep', label: t('account.admin.givenDays.keep') }] : []),
		...GIVEN_DAYS.map((each) => ({
			value: String(each),
			label: t(each ? `account.admin.givenDays.days${each}` : 'account.admin.givenDays.always')
		}))
	]);

	function found(next: AdminGroup | null | undefined) {
		group = next;
		if (!next?.licenses) {
			if (days === 'keep') days = null;
			return;
		}
		({ count, reason } = next.licenses);
		days = 'keep';
	}

	async function find(text: string) {
		codeText = text;
		found(undefined);
		const code = readGroupLink(text) ?? normaliseGroupCode(text);
		if (!code) return;
		const [next = null] = await loadGroups(code).catch(() => []);
		if (codeText === text) found(next);
	}

	async function giveGroup() {
		if (!group) return;
		busy = true;
		try {
			await act({
				action: 'give-group',
				group: group.code,
				count,
				reason,
				...(days !== 'keep' && { days })
			});
			open = false;
			toast(t('act.done.give-group', { count }));
			onDone();
		} catch (error) {
			toast(t('act.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
		}
	}

	/** One at a time, as each is written in the admin log and told; those not reached stay ticked. */
	async function give() {
		if (days === 'keep') return;
		busy = true;
		const count = chosen.length;
		try {
			for (const account of [...chosen]) {
				await act({ action: 'give-pro', account, days, reason });
				chosen = chosen.filter((id) => id !== account);
			}
			open = false;
			toast(t('account.admin.gave', { count }));
		} catch (error) {
			toast(t('act.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
			if (chosen.length < count) onDone();
		}
	}
</script>

<BottomSheet bind:open title={t('account.admin.givePro')} wide>
	<div class="give" data-testid="give-pro">
		<ChoiceGroup
			label={t('account.admin.proTo')}
			layout="joined"
			value={to}
			options={(['people', 'group'] as const).map((value) => ({
				value,
				label: t(`account.admin.proTo.${value}`)
			}))}
			onChange={(value) => {
				to = value;
				if (value === 'people' && days === 'keep') days = null;
			}}
		/>
		<Combobox
			label={t('account.admin.thanks')}
			value={reason}
			options={reasons.map((each) => ({ value: each, label: each }))}
			onChange={(value) => (reason = value.slice(0, MAX_REASON))}
			free
		/>
		<p class="muted">{t('account.admin.thanksHow')}</p>
		<ChoiceGroup
			label={t('act.for')}
			layout="joined"
			value={String(days)}
			options={lengths}
			onChange={(value) =>
				(days =
					value === 'keep' ? value : (GIVEN_DAYS.find((each) => String(each) === value) ?? null))}
		/>
		{#if to === 'people'}
			<SearchField label={t('account.admin.findPeople')} bind:value={search} />
		{:else}
			<div class="pair">
				<TextField
					label={t('account.admin.groupCode')}
					bind:value={() => codeText, (text) => void find(text)}
				/>
				<NumberSelect
					label={t('account.admin.licenses')}
					bind:value={count}
					min={Math.max(1, held?.holders.length ?? 0)}
					max={MAX_GROUP_LICENSES}
					disabled={!group}
				/>
			</div>
		{/if}
		<div class="people" {@attach moreGlow}>
			{#if to === 'group'}
				{#if group}
					<div class="group" data-testid="give-pro-group">
						<p>
							<strong>{group.name}</strong><br />
							<span class="muted"
								>{t('account.admin.groupFacts', {
									owner: group.owner ?? t('friends.noUsername'),
									members: group.members
								})}</span
							>
						</p>
						<p class="muted">{t('account.admin.licensesHow')} {t('groups.proHow')}</p>
					</div>
				{:else}
					<NoneState
						icon="groups"
						text={t(group === null ? 'groups.refused.not-found' : 'account.admin.groupAsk')}
						fill
					/>
				{/if}
			{:else}
				<FilterOptions
					legend={t('account.admin.people')}
					hideLegend
					options={listed.map((each) => ({ value: each.id, label: nameOf(each) }))}
					empty={t('none.accounts')}
					values={chosen}
					ontoggle={(id, on) =>
						(chosen = on ? [...chosen, id] : chosen.filter((each) => each !== id))}
				/>
			{/if}
		</div>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void (to === 'group' ? giveGroup() : give())}
			disabled={busy || !(to === 'group' ? group : chosen.length) || !reason.trim()}
			confirmLabel={to === 'group'
				? t('account.admin.giveLicenses', { count })
				: t('account.admin.giveTo', { count: chosen.length })}
			confirmIcon="gift"
		/>
	</div>
</BottomSheet>

<style>
	.give {
		display: grid;
		gap: var(--space-3);
	}
	/* Its own scroll, so the buttons stay in view however many accounts there are. */
	.people {
		height: 32dvh;
		overflow-y: auto;
	}
	.pair {
		display: grid;
		grid-template-columns: 2fr 1fr;
		align-items: end;
		gap: var(--space-3);
	}
	.group {
		display: grid;
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
