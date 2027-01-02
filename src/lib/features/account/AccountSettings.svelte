<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { copyText } from '#lib/ui/clipboard.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { downloadJson } from '#lib/ui/download.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import type { GivenPlan } from '#lib/core/payments/given-plan.ts';
	import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import { planWord } from '#lib/features/plans/plan-names.ts';
	import SubscriptionCard from '#lib/features/plans/SubscriptionCard.svelte';
	import HandOverList from '#lib/features/workshop/HandOverList.svelte';
	import TeamCard from '#lib/features/workshop/TeamCard.svelte';
	import { changePeople } from '#lib/features/workshop/workshop-api.ts';
	import {
		loadMine,
		myItems,
		myPublished
	} from '#lib/features/workshop/workshop-publish.svelte.ts';
	import { accountApi } from './account-api.ts';
	import AdultRow from './AdultRow.svelte';
	import SecondStepRow from './SecondStepRow.svelte';
	import { withIdentity } from './identity.svelte.ts';
	import { account } from './account.svelte.ts';
	import { deviceAccounts } from './device-accounts.ts';
	import {
		readSignInHash,
		type DeviceSession
	} from '#lib/core/protocol/account/account-protocol.ts';
	import ChangeEmailDialog from './ChangeEmailDialog.svelte';
	import { exportFileName } from './export-file.ts';
	import {
		fileOf,
		planImport,
		readAccountExport,
		type ImportPlan
	} from '#lib/core/protocol/account/import-file.ts';
	import { accountSync } from './sync/sync.svelte.ts';
	import PasswordDialog from './PasswordDialog.svelte';
	// Scripts are shown in the Library now, but signing in here still saves the device's
	// scripts to the profile, which this module does when the user changes.
	import './profile-scripts.svelte.ts';
	import SignInNeeded from './SignInNeeded.svelte';
	import { withPrivacyConsent } from './privacy-consent.svelte.ts';
	import { startAccount } from './start.ts';
	import UsernameDialog from './UsernameDialog.svelte';

	/** In the Profile's Account sheet, which has its own title and frame. */
	let { inSheet = false }: { inSheet?: boolean } = $props();

	let linkError = $state('');
	let sessions = $state.raw<DeviceSession[] | undefined>(undefined);
	let sessionsError = $state('');
	let confirmDelete = $state(false);
	/**
	 * Deleting needs the account ID typed out (Trevor, 2026-10-18), ignoring case and spaces
	 * around it; older accounts' long ids can be pasted from the ID row's copy button.
	 */
	const deletePhrase = $derived(account.user?.id ?? '');

	const deviceName = (session: DeviceSession) =>
		session.current ? t('account.devices.thisDevice', { device: session.device }) : session.device;
	/** "City, Country", roughly, from where the device was last used; None when unknown. */
	const placeName = (session: DeviceSession) =>
		[session.city, session.country && intl.region(session.country)].filter(Boolean).join(', ') ||
		t('common.none');
	let editUsername = $state(false);
	let editEmail = $state(false);
	let editPassword = $state(false);
	let busy = $state(false);

	const date = (ms: number) => intl.date(ms);

	/** A sign-in link: the token is in the hash, which never reaches the server's logs. */
	function openSignInLink(): boolean {
		const link = readSignInHash(location.hash);
		if (!link) return false;
		history.replaceState(history.state, '', location.pathname);
		linkError = '';
		withPrivacyConsent((accepted) => accountApi.verifyLink(link.email, link.token, accepted))
			.then((info) => {
				account.signedIn(info);
				toast(t('account.signIn.done', { email: shownEmail(link.email) }));
			})
			.catch((e) => {
				linkError = t('account.signIn.linkFailed', {
					reason: e instanceof Error ? e.message : String(e)
				});
				void startAccount();
			});
		return true;
	}

	onMount(() => {
		// The root layout already checks the session; a sign-in link replaces that check.
		openSignInLink();
		// The link can also be opened while this page is already showing.
		const onHash = () => void openSignInLink();
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	});

	async function loadSessions(): Promise<void> {
		try {
			sessions = await accountApi.sessions();
			sessionsError = '';
		} catch (e) {
			sessionsError = e instanceof Error ? e.message : String(e);
		}
	}

	$effect(() => {
		if (account.status === 'signed-in') void loadSessions();
		else sessions = undefined;
	});

	async function act(action: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await action();
		} catch (e) {
			toast(t('account.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	const endSession = (id: string) =>
		act(async () => {
			await accountApi.endSession(id);
			await loadSessions();
		});

	// This device's own row signs out here: there is no app header with an account card any more
	// (2026-10-22).
	let nextAccount = $state('');
	let confirmSignOut = $state(false);
	const signOutHere = () =>
		act(async () => {
			// Another account comes into use then, which is said first (Trevor, 2026-12-23).
			const next = account.others > 0 && (await deviceAccounts.list()).find((one) => !one.inUse);
			if (next) {
				nextAccount = next.username ?? shownEmail(next.email);
				confirmSignOut = true;
				return;
			}
			await deviceAccounts.signOut();
			toast(t('account.signedOut'));
		});

	const endOthers = () =>
		act(async () => {
			await accountApi.endOtherSessions();
			await loadSessions();
		});

	const download = () =>
		act(async () => {
			const user = account.user;
			if (!user) return;
			downloadJson(exportFileName(user, new Date()), await accountApi.exportData());
		});

	// ---- Import (Trevor, 2026-10-18): a Download my data file read back in ----

	let importInput = $state<HTMLInputElement>();
	// Not deep state: the pictures and sounds in it can be large.
	let importing = $state.raw<
		{ file: string; plan: ImportPlan; skipped: number; files: Record<string, string> } | undefined
	>();
	let confirmImport = $state(false);

	async function onImportFile(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (!file) return;
		await act(async () => {
			let raw: unknown;
			try {
				raw = JSON.parse(await file.text());
			} catch {
				throw new Error(t('account.import.notExport'));
			}
			const read = readAccountExport(raw);
			if (!read.ok) {
				throw new Error(
					t(read.reason === 'newer' ? 'account.import.newer' : 'account.import.notExport')
				);
			}
			await accountSync.whenReady();
			// A kind this device doesn't sync can't be saved to the account from here.
			const syncing = read.docs.filter((doc) => accountSync.enabled(doc.kind));
			const plan = planImport(
				syncing,
				(kind) => accountSync.docs(kind),
				() => crypto.randomUUID(),
				(kind) => accountSync.merger(kind)
			);
			importing = {
				file: file.name,
				plan,
				files: read.files,
				skipped: read.unknown + read.docs.length - syncing.length
			};
			confirmImport = true;
		});
	}

	const runImport = () =>
		act(async () => {
			if (!importing) return;
			const { plan, files } = importing;
			let count = 0;
			for (const doc of plan.add) {
				const file = fileOf(doc, files);
				if (file === null) continue;
				if (file) await accountApi.putFile(file.hash, file.bytes);
				await accountSync.save(doc.kind, doc.id, doc.body);
				count++;
			}
			await accountSync.syncNow();
			toast(t('account.import.done', { count }));
		});

	/** Who takes over which Workshop item, by its id. */
	let handOvers = $state.raw<Record<string, string>>({});

	function askDelete(): void {
		handOvers = {};
		confirmDelete = true;
		void loadMine();
	}
	const published = $derived(myPublished() ?? []);

	const deleteAccount = () =>
		act(async () => {
			// Before anything is handed over, which stays done if the delete is then refused.
			await withIdentity(accountApi.checkConfirmed);
			// First, so an item that can't be handed over stops the delete rather than going with it.
			for (const [id, name] of Object.entries(handOvers)) {
				await changePeople(id, { action: 'hand-over', name });
				handOvers = Object.fromEntries(Object.entries(handOvers).filter(([other]) => other !== id));
			}
			await withIdentity(accountApi.deleteAccount);
			confirmDelete = false;
			await deviceAccounts.forget();
			const next = account.others > 0 ? (await deviceAccounts.list())[0] : undefined;
			if (next) await deviceAccounts.switchTo(next.id);
			toast(t('account.data.deleted'));
		});

	/** Its plan, and until when if that was given to it free. */
	function planOf(given: GivenPlan | undefined): string {
		const type = planWord(account.pro);
		return given ? t('plans.given.type', { type, howLong: givenWords(given) }) : type;
	}
</script>

<ConfirmDialog
	bind:open={confirmSignOut}
	title={t('account.switch.signOutTitle', {
		name: account.user ? (account.user.username ?? shownEmail(account.user.email)) : ''
	})}
	description={t('account.switch.next', { name: nextAccount })}
	onConfirm={() => act(() => deviceAccounts.signOut())}
>
	<Button
		variant="quiet"
		icon="signOut"
		onclick={() =>
			act(async () => {
				await deviceAccounts.signOutOfAll();
				confirmSignOut = false;
			})}
		disabled={busy}>{t('account.switch.signOutOfAll')}</Button
	>
</ConfirmDialog>

<!-- In the Profile's Account sheet (Trevor, 2026-12-18: Profile and Account on one page, A). -->
<div class="account-settings" data-testid="account-settings">
	<ErrorBoundary area="account">
		{#if account.status === 'signed-in' && account.user}
			<!-- Approved Dec 18 (A, with Trevor's edits): who is signed in with Sign out, then a panel of
			     rows like Settings, a pencil to change each, and Delete account on its own. -->
			<Panel first bare={inSheet}>
				<div class="identity">
					<div class="who">
						<p class="name">{account.user.username ?? shownEmail(account.user.email)}</p>
						{#if account.user.username}<p class="muted">{shownEmail(account.user.email)}</p>{/if}
						<p class="muted small">
							{t('account.you.sinceDate', { date: date(account.user.createdAt) })}
						</p>
					</div>
					<Button variant="quiet" icon="signOut" onclick={signOutHere} disabled={busy}
						>{t('account.signOut')}</Button
					>
				</div>
				<!-- Someone on a friend's plan can always leave it. -->
				{#if PLANS_OPEN || account.admin || account.user?.onPlan}
					<SubscriptionCard />
				{/if}
				<PageSection title={t('codes.useRows')} card>
					<SettingRow label={t('codes.useRow')} description={t('codes.useRowLine')}>
						{#snippet control()}<Button variant="quiet" href={resolve('/use-a-code')}
								>{t('codes.open')}</Button
							>{/snippet}
					</SettingRow>
				</PageSection>
				<PageSection title={t('account.you.signingIn')} card>
					<div class="rows">
						<SettingRow
							label={t('account.you.username')}
							description={account.user.username ?? t('common.none')}
							descriptionTestid="account-username"
						>
							{#snippet control()}<IconButton
									icon="edit"
									label={t('account.username.title')}
									onclick={() => (editUsername = true)}
									disabled={busy}
								/>{/snippet}
						</SettingRow>
						<SettingRow
							label={t('account.you.email')}
							description={shownEmail(account.user.email)}
							descriptionTestid="account-email"
						>
							{#snippet control()}<IconButton
									icon="edit"
									label={t('account.changeEmail.title')}
									onclick={() => (editEmail = true)}
									disabled={busy || account.delivery === 'unavailable'}
								/>{/snippet}
						</SettingRow>
						<SettingRow
							label={t('account.you.password')}
							description={account.user.hasPassword
								? t('account.you.passwordSet')
								: t('common.none')}
							descriptionTestid="account-password"
						>
							{#snippet control()}<IconButton
									icon="edit"
									label={t('account.password.title')}
									onclick={() => (editPassword = true)}
									disabled={busy}
								/>{/snippet}
						</SettingRow>
						<SettingRow
							label={t('account.you.id')}
							description={account.user.id}
							descriptionTestid="account-id"
						>
							{#snippet control()}<IconButton
									icon="copy"
									label={t('account.you.copyId')}
									onclick={() =>
										account.user &&
										copyText(account.user.id, { failed: [t('account.you.copyIdFailed')] })}
								/>{/snippet}
						</SettingRow>
						<AdultRow />
						{#if account.secondStep}<SecondStepRow step={account.secondStep} />{/if}
						<!-- Set by admins in the reports inbox, not here. Every account reads reports from
						     here (Trevor, 2026-10-19); admins also have them in the menu. -->
						<SettingRow
							label={t('account.you.plan')}
							description={planOf(account.user?.given)}
							descriptionTestid="account-plan-name"
						>
							{#snippet control()}<IconButton
									icon="report"
									label={t('shell.navReports')}
									onclick={() => goto(resolve('/reports'))}
								/>{/snippet}
						</SettingRow>
						<!-- Only the team has a role. It arrives with the account, so nothing moves. -->
						{#if account.role}
							<SettingRow
								label={t('account.you.role')}
								description={t(`team.role.${account.role}`)}
								descriptionTestid="account-role"
							>
								{#snippet control()}{/snippet}
							</SettingRow>
						{/if}
					</div>
				</PageSection>
				{#snippet second()}
					<PageSection title={t('account.devices.title')} card>
						{#snippet aside()}
							<Button
								variant="quiet"
								onclick={endOthers}
								disabled={busy || !sessions || sessions.length < 2}
								>{t('account.devices.signOutOthers')}</Button
							>
						{/snippet}
						{#if sessionsError}
							<p class="muted">{sessionsError}</p>
						{:else if sessions}
							<div class="rows" data-testid="devices-table">
								{#each sessions as session (session.id)}
									<SettingRow
										label={deviceName(session)}
										description={t('account.devices.where', {
											place: placeName(session),
											date: date(session.lastSeenAt)
										})}
									>
										{#snippet control()}
											<!-- Signing out is not a delete: a text button (Trevor, 2026-10-18). -->
											<Button
												variant="quiet"
												icon="signOut"
												aria-label={t('account.devices.signOutDevice', {
													device: deviceName(session)
												})}
												onclick={() => (session.current ? signOutHere() : endSession(session.id))}
												disabled={busy}>{t('account.devices.signOut')}</Button
											>
										{/snippet}
									</SettingRow>
								{/each}
							</div>
						{:else}
							<p class="muted">{t('account.loading')}</p>
						{/if}
					</PageSection>

					<!-- Keys for apps, scripts and AI agents have a page of their own (Trevor, 2026-12-19:
					     "Should we have a special subpage for this? Feels important"). -->
					<PageSection title={t('api-keys.title')} card>
						<div class="rows">
							<SettingRow label={t('api-keys.title')} description={t('api-keys.cardLine')}>
								{#snippet control()}<Button
										variant="quiet"
										href={resolve('/account/api-keys')}
										aria-label={t('api-keys.title')}>{t('api-keys.open')}</Button
									>{/snippet}
							</SettingRow>
							<SettingRow label={t('webhooks.title')} description={t('webhooks.cardLine')}>
								{#snippet control()}<Button
										variant="quiet"
										href={resolve('/account/webhooks')}
										aria-label={t('webhooks.title')}>{t('api-keys.open')}</Button
									>{/snippet}
							</SettingRow>
						</div>
					</PageSection>

					<!-- Who publishes as this account, such as a studio's (Trevor, 2026-12-22). -->
					<TeamCard />

					<PageSection title={t('account.data.title')} card>
						<div class="rows">
							<SettingRow
								label={t('account.data.download')}
								description={t('account.data.downloadLine')}
							>
								{#snippet control()}<Button
										variant="quiet"
										icon="download"
										aria-label={t('account.data.download')}
										onclick={download}
										disabled={busy}>{t('account.data.downloadButton')}</Button
									>{/snippet}
							</SettingRow>
							<SettingRow
								label={t('account.data.import')}
								description={t('account.data.importLine')}
							>
								{#snippet control()}<Button
										variant="quiet"
										icon="uploadFile"
										aria-label={t('account.data.import')}
										onclick={() => importInput?.click()}
										disabled={busy}>{t('account.data.importButton')}</Button
									>{/snippet}
							</SettingRow>
							<input
								bind:this={importInput}
								class="file"
								type="file"
								accept=".json,application/json"
								aria-label={t('account.data.import')}
								onchange={onImportFile}
							/>
						</div>
					</PageSection>

					<!-- Its own section, apart from everything else (Trevor, 2026-10-18 and 2026-12-18). -->
					<PageSection title={t('account.data.delete')} card>
						<p class="delete-line">{t('account.data.deleteLine')}</p>
						<div class="buttons">
							<Button variant="danger" icon="remove" onclick={askDelete} disabled={busy}
								>{t('account.data.delete')}</Button
							>
						</div>
					</PageSection>
				{/snippet}
			</Panel>
		{:else}
			<SignInNeeded notice={linkError || undefined} />
		{/if}
	</ErrorBoundary>
</div>

<ConfirmDialog
	bind:open={confirmImport}
	title={t('account.import.title')}
	description={importing ? t('account.import.text', { file: importing.file }) : undefined}
	disabled={busy || !importing || importing.plan.add.length === 0}
	onConfirm={runImport}
>
	{#if importing}
		<table class="import" data-testid="import-plan">
			<tbody>
				<tr><th scope="row">{t('account.import.add')}</th><td>{importing.plan.add.length}</td></tr>
				<tr><th scope="row">{t('account.import.same')}</th><td>{importing.plan.same}</td></tr>
				<tr><th scope="row">{t('account.import.skipped')}</th><td>{importing.skipped}</td></tr>
			</tbody>
		</table>
	{/if}
</ConfirmDialog>

<UsernameDialog bind:open={editUsername} />
<ChangeEmailDialog bind:open={editEmail} />
<PasswordDialog bind:open={editPassword} />

<ConfirmDialog
	bind:open={confirmDelete}
	title={t('account.data.confirmTitle')}
	danger
	disabled={busy}
	confirmPhrase={deletePhrase}
	onConfirm={deleteAccount}
>
	<p>{t('account.data.confirmText')}</p>
	<!-- Their Workshop items are taken down with the account (Trevor, 2026-12-18); copies people
	     downloaded stay on their devices. -->
	{#if published.length}
		<p>
			{published.some((item) => myItems.collaborators(item.id).length)
				? t('account.data.workshopHandOver')
				: t('account.data.workshopGoes', { count: published.length })}
		</p>
		<HandOverList items={published} bind:chosen={handOvers} />
	{/if}
</ConfirmDialog>

<style>
	.account-settings {
		display: grid;
		gap: var(--space-4);
		min-inline-size: 0;
		container-type: inline-size;
	}
	.identity {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--panel-inset);
	}
	.identity :global(.button) {
		flex-shrink: 0;
		white-space: nowrap;
	}
	.who {
		min-inline-size: 0;
	}
	.who p {
		margin: 0;
	}
	.name {
		color: var(--heading);
		font-size: 1.35rem;
		overflow-wrap: anywhere;
	}
	.small {
		font-size: 0.9em;
	}
	.rows {
		display: grid;
	}
	.rows :global(.description),
	.muted {
		font-family: var(--font-account);
		overflow-wrap: anywhere;
	}
	.delete-line {
		margin: 0 0 var(--space-3);
	}
	/* The file picker opens from the Import data button. */
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.import {
		border-collapse: collapse;
		margin-top: var(--space-2);
	}
	.import th {
		text-align: start;
		font-weight: var(--text-weight);
		padding: var(--space-1) var(--space-4) var(--space-1) 0;
	}
	.import td {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.muted {
		margin: 0;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
