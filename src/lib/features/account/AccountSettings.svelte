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
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { downloadJson } from '#lib/ui/download.ts';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { loadMine, myPublished } from '#lib/features/workshop/workshop-publish.svelte.ts';
	import { accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import { readSignInHash, type DeviceSession } from './account-protocol.ts';
	import ChangeEmailDialog from './ChangeEmailDialog.svelte';
	import { exportFileName } from './export-file.ts';
	import { planImport, readAccountExport, type ImportPlan } from './import-file.ts';
	import { accountSync } from './sync/sync.svelte.ts';
	import PasswordDialog from './PasswordDialog.svelte';
	// Scripts are shown in the Library now, but signing in here still saves the device's
	// scripts to the profile, which this module does when the user changes.
	import './profile-scripts.svelte.ts';
	import SignInPanel from './SignInPanel.svelte';
	import PrivacyConsent from './PrivacyConsent.svelte';
	import FirstSignIn from './FirstSignIn.svelte';
	import { withPrivacyConsent } from './privacy-consent.svelte.ts';
	import { startAccount } from './start.ts';
	import UsernameDialog from './UsernameDialog.svelte';

	let linkError = $state('');
	let sessions = $state.raw<DeviceSession[] | undefined>(undefined);
	let sessionsError = $state('');
	let confirmDelete = $state(false);
	/**
	 * Deleting needs the account ID typed out (Trevor, 2026-10-18), ignoring case and spaces
	 * around it; older accounts' long ids can be pasted from the ID row's copy button.
	 */
	let typed = $state('');
	const deletePhrase = $derived(account.user?.id ?? '');
	const deleteTyped = $derived(
		deletePhrase !== '' && typed.trim().toLowerCase() === deletePhrase.toLowerCase()
	);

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
				toast(t('account.signIn.done', { email: link.email }));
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
	const signOutHere = () =>
		act(async () => {
			await account.signOut();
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
	let importing = $state<{ file: string; plan: ImportPlan; skipped: number } | undefined>();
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
				skipped: read.unknown + read.docs.length - syncing.length
			};
			confirmImport = true;
		});
	}

	const runImport = () =>
		act(async () => {
			const plan = importing?.plan;
			if (!plan) return;
			for (const doc of plan.add) await accountSync.save(doc.kind, doc.id, doc.body);
			await accountSync.syncNow();
			toast(t('account.import.done', { count: plan.add.length }));
		});

	function askDelete(): void {
		typed = '';
		confirmDelete = true;
		void loadMine();
	}
	const published = $derived(myPublished() ?? []);

	const deleteAccount = () =>
		act(async () => {
			await accountApi.deleteAccount();
			confirmDelete = false;
			account.forget();
			toast(t('account.data.deleted'));
		});
</script>

<!-- In the Profile's Account sheet (Trevor, 2026-12-18: Profile and Account on one page, A). -->
<div class="account-settings" data-testid="account-settings">
	<ErrorBoundary area="account">
		{#if account.status === 'signed-in' && account.user}
			<!-- Approved Dec 18 (A, with Trevor's edits): who is signed in with Sign out, then cards of
			     rows like Settings, a pencil to change each, and Delete account on its own. -->
			<div class="identity">
				<div class="who">
					<p class="name">{account.user.username ?? account.user.email}</p>
					{#if account.user.username}<p class="muted">{account.user.email}</p>{/if}
					<p class="muted small">
						{t('account.you.sinceDate', { date: date(account.user.createdAt) })}
					</p>
				</div>
				<Button variant="quiet" icon="signOut" onclick={signOutHere} disabled={busy}
					>{t('account.signOut')}</Button
				>
			</div>
			<div class="columns">
				<div class="column">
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
								description={account.user.email}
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
							<!-- Set by admins in the reports inbox, not here. Every account reads reports from
							     here (Trevor, 2026-10-19); admins also have them in the menu. -->
							<SettingRow
								label={t('account.you.type')}
								description={account.admin ? t('account.you.typeAdmin') : t('account.you.typeUser')}
								descriptionTestid="account-type"
							>
								{#snippet control()}<IconButton
										icon="report"
										label={t('shell.navReports')}
										onclick={() => goto(resolve('/reports'))}
									/>{/snippet}
							</SettingRow>
						</div>
					</PageSection>
				</div>
				<div class="column">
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
				</div>
			</div>
		{:else}
			<section class="card" aria-labelledby="sign-in">
				<h2 id="sign-in">{t('account.signIn.title')}</h2>
				<p class="muted">{t('account.signIn.intro')}</p>
				<SignInPanel notice={linkError} />
			</section>
		{/if}
	</ErrorBoundary>
</div>

<PrivacyConsent />
<FirstSignIn />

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
	disabled={busy || !deleteTyped}
	onConfirm={deleteAccount}
>
	<p>{t('account.data.confirmText')}</p>
	<!-- Their Workshop items are taken down with the account (Trevor, 2026-12-18); copies people
	     downloaded stay on their devices. -->
	{#if published.length}
		<p>{t('account.data.workshopGoes', { count: published.length })}</p>
		<ul class="published" data-testid="delete-workshop-items">
			{#each published as item (item.id)}<li>{item.name}</li>{/each}
		</ul>
	{/if}
	<!-- The phrase on its own line, in plain text: field labels are set in capitals. -->
	<p class="phrase-intro">{t('account.data.typeBelow')}</p>
	<p class="phrase">{deletePhrase}</p>
	<TextField
		plain
		hideLabel
		label={t('account.data.typeToConfirm', { phrase: deletePhrase })}
		bind:value={typed}
		autocomplete="off"
		spellcheck={false}
		disabled={busy}
		oncommit={() => {
			if (!deleteTyped) return false;
			confirmDelete = false;
			void deleteAccount();
		}}
	/>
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
		padding: var(--space-3) var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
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
	/* Side by side once there is room for two cards (the /account page on a computer); one
	   column in the Profile's sheet. */
	.columns,
	.column {
		display: grid;
		gap: var(--space-4);
		align-items: start;
		min-inline-size: 0;
	}
	@container (min-width: 60rem) {
		.columns {
			grid-template-columns: 1fr 1fr;
		}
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
	.published {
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
		font-weight: normal;
		padding: var(--space-1) var(--space-4) var(--space-1) 0;
	}
	.import td {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--section-title-size);
	}
	.card {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
	}
	.card h2 {
		margin: 0;
	}
	/* Label, value, and the value's edit button (or nothing). */
	/* A value with no button after it. */
	/* What people read and type exactly, in the plain account font (Trevor, 2026-10-18). */
	.muted {
		margin: 0;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.phrase-intro {
		margin: var(--space-2) 0 0;
	}
	.phrase {
		margin: 0 0 var(--space-2);
		font-weight: bold;
		overflow-wrap: anywhere;
	}
</style>
