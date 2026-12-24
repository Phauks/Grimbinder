<script lang="ts">
	import { GIVEN_DAYS, type GivenDays } from '#lib/core/payments/given-plan.ts';
	import { act } from '#lib/features/admin/act-api.ts';
	import { MAX_REASON } from '#lib/features/admin/act-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilterOptions from '#lib/ui/table/FilterOptions.svelte';
	import type { AdminAccount } from './admin-accounts-protocol.ts';

	/**
	 * Gives Pro free to the people an admin ticks (core/payments/given-plan.ts). What it thanks
	 * them for is also their group, so choosing words already used adds them to it.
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
	let days = $state<GivenDays>(null);
	let reason = $state('');

	export function ask(start: { people?: string[]; reason?: string } = {}): void {
		chosen = start.people ?? [];
		reason = start.reason ?? '';
		days = null;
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
	const lengths = GIVEN_DAYS.map((each) => ({
		value: String(each),
		label: t(each ? `account.admin.givenDays.days${each}` : 'account.admin.givenDays.always')
	}));

	/** One at a time, as each is written in the admin log and told; those not reached stay ticked. */
	async function give() {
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
			onChange={(value) => (days = GIVEN_DAYS.find((each) => String(each) === value) ?? null)}
		/>
		<SearchField label={t('account.admin.findPeople')} bind:value={search} />
		<div class="people" {@attach moreGlow}>
			<FilterOptions
				legend={t('account.admin.people')}
				hideLegend
				options={listed.map((each) => ({ value: each.id, label: nameOf(each) }))}
				empty={t('none.accounts')}
				values={chosen}
				ontoggle={(id, on) =>
					(chosen = on ? [...chosen, id] : chosen.filter((each) => each !== id))}
			/>
		</div>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void give()}
			disabled={busy || !chosen.length || !reason.trim()}
			confirmLabel={t('account.admin.giveTo', { count: chosen.length })}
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
	.muted {
		margin: 0;
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
</style>
