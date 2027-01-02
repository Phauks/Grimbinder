<script lang="ts">
	import { STATUS_URL } from '#lib/core/brand.ts';
	import { resolve } from '$app/paths';
	import { buildInfo as info } from '#lib/build-info.ts';
	import { REPOSITORY_URL, shortCommit, sourceUrl } from '#lib/features/about/report-issue.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
	import UpdateChanges from '#lib/features/about/UpdateChanges.svelte';
	import { updateCheck } from '#lib/features/about/update-check.svelte.ts';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import FactList, { type Fact } from '#lib/ui/layout/FactList.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { UPDATE_ORDERS } from '#lib/ui/preferences.ts';
	import SettingChoice from '#lib/ui/settings/SettingChoice.svelte';

	const does = $derived<Fact[]>([
		{ icon: 'library', name: t('about.does.kinds'), text: t('about.does.kinds.text') },
		{ icon: 'players', name: t('about.does.where'), text: t('about.does.where.text') },
		{ icon: 'timer', name: t('about.does.host'), text: t('about.does.host.text') },
		{ icon: 'deal', name: t('about.does.table'), text: t('about.does.table.text') },
		{ icon: 'buildMode', name: t('about.does.make'), text: t('about.does.make.text') },
		{ icon: 'account', name: t('about.does.free'), text: t('about.does.free.text') },
		{ icon: 'download', name: t('about.does.offline'), text: t('about.does.offline.text') }
	]);

	const ORDERS = { before: 'about.installBefore', after: 'about.installAfter' } as const;
	const RESULT = {
		idle: '',
		checking: 'shell.updateChecking',
		downloading: 'shell.updateDownloading',
		current: 'shell.updateCurrent',
		ready: 'shell.updateFound',
		failed: 'shell.updateCheckFailed',
		unsupported: 'shell.updateUnsupported'
	} as const;
	// A build waiting to be taken says so, whoever found it; one that is no update
	// (update-check.svelte.ts `offered`) reads as up to date.
	const result = $derived(
		updateCheck.offered
			? RESULT.ready
			: RESULT[updateCheck.result === 'ready' ? 'current' : updateCheck.result]
	);

	// What the waiting build changed, here as on the update card, so About need not be left to
	// see it (Trevor, 2026-10-19). In a dialog, so the version line never grows.
	let changesOpen = $state(false);
	$effect(() => {
		if (updateCheck.ready) void updateCheck.loadChanges();
	});

	// "Checked 18:58" today, with the date on other days.
	function checkedText(at: number): string {
		const today = new Date().toDateString() === new Date(at).toDateString();
		const time = intl.date(
			at,
			today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }
		);
		return t('shell.updateCheckedAt', { time });
	}
	// While a check runs, only where it has got: checking, then the download (Trevor,
	// 2026-10-18: "give status of download"), then the usual "Checked … · Update ready".
	const status = $derived(
		updateCheck.result === 'checking'
			? t('shell.updateChecking')
			: updateCheck.result === 'downloading'
				? updateCheck.percent === undefined
					? t('shell.updateDownloading')
					: updateCheck.bytes
						? // Sizes too (Trevor, 2026-10-18): "2.4 MB of 6.1 MB · 39%".
							t('shell.updateDownloadingSize', {
								done: formatBytes(updateCheck.bytes.done),
								total: formatBytes(updateCheck.bytes.total),
								percent: intl.number(updateCheck.percent / 100, { style: 'percent' })
							})
						: t('shell.updateDownloadingPercent', {
								percent: intl.number(updateCheck.percent / 100, { style: 'percent' })
							})
				: [updateCheck.checkedAt ? checkedText(updateCheck.checkedAt) : '', result ? t(result) : '']
						.filter(Boolean)
						.join(' · ')
	);
</script>

<!-- The one About in the app: its own page in the menu's App group, since it holds no settings
     (2026-10-23; it was a Settings section before). What the app is and does comes first, then
     the version, contact and links beside it (Trevor, 2026-12-23: option A, "Front page"). -->
<Page>
	<div class="front">
		<div class="logo"><AppName pressable /></div>
		<div class="intro">
			<p class="lead">{t('about.intro')}</p>
			<p class="muted" data-testid="about-maker">{t('about.madeBy')}</p>
			<div class="row">
				<Button variant="accent" icon="preview" href={resolve('/features')}
					>{t('about.features')}</Button
				>
				<Button icon="faq" href={resolve('/faq')}>{t('about.questions')}</Button>
			</div>
		</div>
	</div>
	<Panel>
		<PageSection title={t('about.does')} card><FactList facts={does} /></PageSection>
		{#snippet second()}
			<PageSection title={t('about.version')} card>
				<div class="version">
					<!-- The day first: the number stays the same from one update to the next. -->
					<p class="updated">
						{t('about.updated', {
							date: intl.date(Date.parse(info.builtAt), { dateStyle: 'long' })
						})}
					</p>
					<p class="muted">
						{t('about.number', { version: info.version })} ·
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
						<a href="{REPOSITORY_URL}/commit/{info.commit}" target="_blank" rel="noopener"
							>{shortCommit(info)}</a
						>
					</p>
					<!-- Check for updates becomes Update now in its place while a build waits, as in the
					     menu, and Changelog then shows that build's changes. Each keeps its width, so
					     nothing moves. -->
					<div class="actions">
						{#if updateCheck.offered}
							<Button
								variant="accent"
								icon="refresh"
								data-testid="update-refresh"
								onclick={() => void updateCheck.refresh()}>{t('shell.updateNow')}</Button
							>
						{:else}
							<Button
								icon="refresh"
								data-testid="check-updates"
								disabled={updateCheck.result === 'checking' || updateCheck.result === 'downloading'}
								onclick={() => void updateCheck.check()}>{t('shell.checkUpdates')}</Button
							>
						{/if}
						{#if updateCheck.offered && updateCheck.changes}
							<Button variant="quiet" icon="changes" onclick={() => (changesOpen = true)}
								>{t('shell.changelog')}</Button
							>
						{:else}
							<Button variant="quiet" icon="changes" href={resolve('/changelog')}
								>{t('shell.changelog')}</Button
							>
						{/if}
					</div>
					<!-- When it last checked and the result, on a line kept free for them and cut off
					     rather than wrapped, so nothing moves (Trevor, 2026-10-18). -->
					<p class="result" role="status" data-testid="update-check-result">{status}</p>
					<SettingChoice
						label={t('about.installUpdates')}
						layout="joined"
						value={preferences.current.updateOrder}
						options={UPDATE_ORDERS.map((value) => ({ value, label: t(ORDERS[value]) }))}
						onChange={(updateOrder) => preferences.update({ updateOrder })}
					/>
				</div>
			</PageSection>
			<PageSection title={t('about.contact')} card>
				<p>{t('about.contact.text')}</p>
				<div class="row">
					<Button icon="report" onclick={() => void reportWithDiagnostics()}
						>{t('shell.submitFeedback')}</Button
					>
					<span class="link"><SupportEmail /></span>
				</div>
			</PageSection>
			<PageSection title={t('about.more')} card>
				<ul class="links">
					<li class="link"><a href={resolve('/credits')}>{t('shell.credits')}</a></li>
					<!-- The AGPL asks a site to offer its users the source of what it runs. -->
					<li class="link">
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
						<a href={sourceUrl(info)} target="_blank" rel="noopener">{t('about.source')}</a>
					</li>
					<li class="link"><a href={resolve('/privacy')}>{t('shell.privacy')}</a></li>
					<li class="link"><a href={resolve('/terms')}>{t('shell.terms')}</a></li>
					<li class="link"><a href={resolve('/security-and-rules')}>{t('shell.security')}</a></li>
					<li class="link"><a href={resolve('/age-requirements')}>{t('shell.ages')}</a></li>
					<li class="link">
						<a data-testid="status-link" href={STATUS_URL} target="_blank" rel="external noopener"
							>{t('shell.status')}</a
						>
					</li>
				</ul>
			</PageSection>
		{/snippet}
	</Panel>
	{#if updateCheck.changes}
		<Dialog bind:open={changesOpen} title={t('shell.whatChanged')}>
			<UpdateChanges changes={updateCheck.changes} />
		</Dialog>
	{/if}
</Page>

<style>
	.front {
		display: grid;
		gap: var(--space-4);
		padding-block: var(--space-3) var(--space-2);
	}
	.logo {
		--logo-height: calc(6 * var(--u));
	}
	.intro {
		display: grid;
		gap: var(--space-3);
	}
	/* The logo beside the words where there is room for both. */
	@media (min-width: 60rem) {
		.front {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: calc(3 * var(--u));
			padding-block: var(--space-4);
		}
		.logo {
			--logo-height: calc(5 * var(--u));
		}
	}
	@media (min-width: 75rem) {
		.logo {
			--logo-height: calc(7.5 * var(--u));
		}
	}
	p {
		margin: 0;
	}
	.lead {
		max-width: 34ch;
		font-size: 1.3rem;
		line-height: calc(1.35 * var(--line-spacing));
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	.version {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.updated {
		font-size: 1.05rem;
		font-weight: 700;
	}
	.muted,
	.result {
		color: var(--on-surface-muted);
	}
	.muted a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: inherit;
	}
	.actions {
		display: grid;
		grid-template-columns: minmax(0, 4fr) minmax(0, 3fr);
		gap: var(--space-2);
		max-width: calc(22 * var(--u));
		margin-bottom: var(--space-1);
	}
	.result {
		min-height: 1lh;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 0.85rem;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.link :global(a) {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: var(--heading);
		overflow-wrap: anywhere;
	}
</style>
