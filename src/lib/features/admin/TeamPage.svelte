<script lang="ts">
	import { resolve } from '$app/paths';
	import { CODE_LENGTH } from '#lib/core/protocol/account/account-protocol.ts';
	import {
		GIVEN_ROLES,
		mayChoose,
		type GivenRole,
		type Team,
		type TeamChange,
		type TeamMember
	} from '#lib/core/protocol/admin/team-protocol.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { signAccountOut } from '#lib/features/account/admin-accounts-api.ts';
	import AdminCode from '#lib/features/account/AdminCode.svelte';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { nameWords } from './act-words.ts';
	import RoleRights from './RoleRights.svelte';
	import { changeTeam, loadTeam } from './team-api.ts';

	// Team, at /team (Trevor, 2026-12-27: "What happens when I have 9 accounts and add a 10th
	// admin?"): who runs the site. Every admin sees it; only owners choose admins, and owners and
	// admins choose moderators (`mayChoose`, which the server checks).

	const access = $derived(adminAccess.current);
	let team = $state.raw<Team>();
	/** It didn't come, and there is none to show. */
	let failed = $state(false);
	/** Who is open, by address: one Cloudflare names may have no account. */
	let openEmail = $state<string>();
	const shown = $derived(team?.members.find(({ email }) => email === openEmail));
	let asking = $state<TeamChange['action']>();
	let signingOut = $state(false);
	let who = $state('');
	let role = $state<GivenRole>('moderator');
	let code = $state('');
	let busy = $state(false);

	/** An account with no second step is the local server's, which asks for no code. */
	const coded = $derived(account.secondStep === 'done');
	const ready = $derived(
		!busy &&
			(!coded || code.length === CODE_LENGTH) &&
			(asking !== 'add' || !!who.trim()) &&
			(asking !== 'role' || role !== shown?.role)
	);
	const choosing = $derived(asking === 'add' || asking === 'role');
	const roles = $derived(
		GIVEN_ROLES.map((value) => ({
			value,
			label: t(`team.role.${value}`),
			disabled: !mayChoose(team?.mine, value)
		}))
	);
	const name = (member: TeamMember) => member.username ?? member.email;
	const given = ({ by }: TeamMember) => (by === undefined ? t('team.cloudflare') : nameWords(by));

	async function refresh() {
		try {
			team = await loadTeam();
			failed = false;
		} catch {
			if (!(await adminAccess.stillAdmin())) return;
			if (team) toast(t('team.loadFailed'), t('reports.sendFailedDetail'));
			else failed = true;
		}
	}
	$effect(() => {
		if (access === 'open') void refresh();
	});

	function ask(action: TeamChange['action']) {
		who = '';
		code = '';
		role = action === 'role' && shown?.role === 'admin' ? 'admin' : 'moderator';
		asking = action;
	}

	async function confirm() {
		const action = asking;
		if (!action) return;
		const change: TeamChange =
			action === 'add'
				? { action, who, role }
				: action === 'role'
					? { action, account: shown?.id ?? '', role }
					: { action, account: shown?.id ?? '' };
		busy = true;
		try {
			team = await changeTeam(change, coded ? code : undefined);
			asking = undefined;
			toast(t(`team.done.${action}`));
		} catch (error) {
			// No code works twice, and a refusal may have used this one.
			code = '';
			toast(t('team.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
		}
	}

	async function signOut() {
		if (!shown?.id) return;
		try {
			await signAccountOut(shown.id);
			toast(t('act.done.signed-out'));
			await refresh();
		} catch {
			toast(t('account.admin.actionFailed'), t('reports.sendFailedDetail'));
		}
	}

	type Column = 'name' | 'role' | 'step' | 'by' | 'used';
	const columns = $derived<DataColumn<Column, TeamMember>[]>([
		{
			id: 'name',
			label: t('team.name'),
			rowHeader: true,
			flush: true,
			width: 'minmax(9rem, 32fr)',
			value: (member) => [name(member), member.email]
		},
		{
			id: 'role',
			label: t('team.role'),
			flush: true,
			width: 'minmax(5.25rem, 14fr)',
			secondLine: true,
			value: ({ role }) => t(`team.role.${role}`)
		},
		{
			id: 'step',
			label: t('team.step'),
			flush: true,
			width: 'minmax(9.75rem, 17fr)',
			secondLine: true,
			value: ({ secondStep }) => t(secondStep ? 'team.step.on' : 'team.step.off')
		},
		{
			id: 'by',
			label: t('team.by'),
			flush: true,
			width: 'minmax(6rem, 16fr)',
			wide: true,
			value: given
		},
		{
			id: 'used',
			label: t('account.admin.lastUsed'),
			flush: true,
			width: 'minmax(6rem, 12fr)',
			wider: true,
			value: ({ lastSeenAt }) => (lastSeenAt === undefined ? null : intl.date(lastSeenAt))
		}
	]);

	/** What may be done to the one open, and under each row why it can't be, or what it does. */
	const own = $derived(shown?.id !== undefined && shown.id === account.user?.id);
	const mayEnd = $derived(!!shown?.id && mayChoose(team?.mine, shown.role));
	const mayRole = $derived(!!shown?.id && team?.mine === 'owner' && shown.role !== 'owner');
	const mayTouch = $derived(
		team?.mine === 'owner' || (!!shown && mayChoose(team?.mine, shown.role))
	);
	const mayReset = $derived(!!shown?.secondStep && !own && mayTouch);
	const roleLine = $derived(
		shown?.role === 'owner'
			? t('team.removeOwner')
			: t(team?.mine === 'owner' ? 'team.changeHelp' : 'team.ownersOnly')
	);
	const removeLine = $derived(
		shown?.role === 'owner'
			? t('team.removeOwner')
			: t(mayTouch ? 'team.removeHelp' : 'team.ownersOnly')
	);
	const resetLine = $derived(
		t(own ? 'team.resetOwn' : mayTouch ? 'team.resetHelp' : 'team.ownersOnly')
	);
</script>

{#snippet forward()}<Icon name="forward" />{/snippet}
{#snippet nothing()}{/snippet}

<Page title={t('team.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={access !== 'open'}
			onclick={() => void refresh()}
		/>
	{/snippet}
	<AdminGate text={t('team.adminsOnly')} {failed} onRetry={() => void refresh()}>
		<div class="team">
			<div class="tools">
				<p class="muted" data-testid="team-note">
					{!team || team.mine === 'owner'
						? ''
						: t(team.owned ? 'team.ownersChoose' : 'team.noOwner')}
				</p>
				<Button icon="add" disabled={!team} onclick={() => ask('add')}>
					{t('team.add')}
				</Button>
			</div>
			<DataTable
				label={t('team.title')}
				{columns}
				rows={team?.members ?? []}
				key={(member) => member.email}
				narrow="hide"
				fit="container"
				hideKey="team"
				pageSize={50}
				none={team ? { icon: 'accounts', text: t('common.none') } : { text: t('account.loading') }}
				testid="team"
			>
				{#snippet cell(member, column)}
					<button
						type="button"
						class="open"
						tabindex={column.id === 'name' ? undefined : -1}
						onclick={() => (openEmail = member.email)}
					>
						{#if column.id === 'name'}
							<span class="member">
								<span class="face"><Avatar name={name(member)} /></span>
								<span class="names"
									><span class="name">{name(member)}</span><span class="muted"
										>{member.id === undefined
											? t('team.noAccount')
											: member.username === null
												? t('reports.noUsername')
												: member.email}</span
									></span
								>
							</span>
						{:else if column.id === 'role'}
							<span class:owner={member.role === 'owner'}>{t(`team.role.${member.role}`)}</span>
						{:else if column.id === 'step'}
							<span class="step" class:off={!member.secondStep}
								><Icon name={member.secondStep ? 'check' : 'warning'} />{t(
									member.secondStep ? 'team.step.on' : 'team.step.off'
								)}</span
							>
						{:else if column.id === 'by'}
							<span class="names"
								><span>{given(member)}</span>{#if member.at}<span class="muted"
										>{intl.date(member.at)}</span
									>{/if}</span
							>
						{:else}
							<span class:muted={!member.lastSeenAt}
								>{member.lastSeenAt ? intl.date(member.lastSeenAt) : t('common.none')}</span
							>
						{/if}
					</button>
				{/snippet}
			</DataTable>
		</div>
	</AdminGate>
</Page>

<Dialog
	bind:open={() => !!shown && !asking, (is) => (openEmail = is ? openEmail : undefined)}
	title={shown ? name(shown) : ''}
	description={shown && `${t(`team.role.${shown.role}`)}, ${shown.email}`}
>
	{#if shown}
		<ul data-testid="team-member">
			<ItemRow
				icon="history"
				name={t('team.did')}
				line={t('team.didHelp')}
				href={shown.id
					? `${resolve('/admin-log')}#${encodeURIComponent(nameWords(shown.username))}`
					: undefined}
				state={shown.id ? forward : nothing}
			/>
			<ItemRow
				icon="signOut"
				name={t('account.admin.signOut')}
				line={t('account.admin.onDevices', { count: shown.devices })}
				onclick={shown.devices ? () => (signingOut = true) : undefined}
				state={shown.devices ? forward : nothing}
			/>
			<ItemRow
				icon="lock"
				name={t('team.reset')}
				line={resetLine}
				onclick={mayReset ? () => ask('reset-step') : undefined}
				state={mayReset ? forward : nothing}
			/>
			<ItemRow
				icon="protected"
				name={t('team.change')}
				line={roleLine}
				onclick={mayRole ? () => ask('role') : undefined}
				state={mayRole ? forward : nothing}
			/>
			<ItemRow
				icon="block"
				name={t('team.remove')}
				line={removeLine}
				onclick={mayEnd ? () => ask('remove') : undefined}
				state={mayEnd ? forward : nothing}
			/>
		</ul>
	{/if}
</Dialog>

<Dialog
	bind:open={() => !!asking, (is) => (asking = is ? asking : undefined)}
	title={t(`team.title.${asking ?? 'add'}`, { name: shown ? name(shown) : '' })}
>
	<div class="form" data-testid="team-change">
		{#if asking === 'add'}<TextField label={t('team.who')} bind:value={who} />{/if}
		{#if choosing}
			<ChoiceGroup
				label={t('team.role')}
				layout="joined"
				value={role}
				options={roles}
				onChange={(value) => (role = value)}
			/>
			<RoleRights {role} />
		{:else}
			<p>{t(`team.what.${asking === 'reset-step' ? asking : 'remove'}`)}</p>
		{/if}
		{#if coded}<AdminCode bind:value={code} />{/if}
		<p class="muted">{t('team.emailed')}</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (asking = undefined)}
			onConfirm={() => void confirm()}
			disabled={!ready}
			danger={asking === 'remove'}
			confirmLabel={t(`team.button.${asking ?? 'add'}`)}
			confirmIcon={asking === 'add' ? 'add' : 'check'}
		/>
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={signingOut}
	title={t('account.admin.signOutTitle')}
	description={t('account.admin.signOutText', { email: shown?.email ?? '' })}
	onConfirm={() => void signOut()}
/>

<style>
	.team,
	.form {
		display: grid;
		gap: var(--space-4);
	}
	.tools {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
	.open {
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.member {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
	}
	.face {
		flex: none;
		inline-size: 2.5rem;
		block-size: 2.5rem;
	}
	.names {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		font-weight: bold;
	}
	.muted {
		font-weight: var(--text-weight);
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
	.owner {
		color: var(--heading);
	}
	.step {
		display: flex;
		align-items: center;
		gap: 0.4em;
	}
	.step :global(svg) {
		color: var(--on-surface-muted);
	}
	.off,
	.off :global(svg) {
		color: var(--warning, var(--heading));
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
