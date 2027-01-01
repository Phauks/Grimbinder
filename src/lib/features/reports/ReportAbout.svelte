<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import { downloadSentDraft } from './report-files.ts';
	import { subjectName } from './report-subject.ts';
	import type {
		Report,
		ReportSubject,
		ReportSubjectKind
	} from '#lib/core/protocol/reports/reports-protocol.ts';

	/**
	 * What a report is about, for the admins and moderators: who or what it is with a button that opens it, and
	 * the words of a reported message. They can open no chat.
	 */
	let { report, moderator = false }: { report: Report; moderator?: boolean } = $props();

	const ICONS: Record<ReportSubjectKind, IconSlot> = {
		account: 'profile',
		game: 'players',
		group: 'groups',
		item: 'library',
		post: 'forum',
		event: 'events',
		scheduled: 'timer'
	};
	const about = $derived(report.about);
	const name = $derived(subjectName(report));

	/** Who answers for it, how long they have been here, and how often they were reported. */
	const line = $derived.by(() => {
		const account = about?.account;
		if (!about || !account) return t('common.none');
		const who = account.username ?? t('reports.noUsername');
		if (account.earlier === undefined || account.createdAt === undefined) {
			// All a moderator is told of the account is its username.
			if (about.kind === 'group') return t('reports.about.owner', { name: who });
			if (about.kind === 'post') return t('reports.about.by', { name: who });
			return about.kind === 'game' ? t('reports.about.host', { name: who }) : '';
		}
		const earlier = account.earlier
			? t('reports.about.earlier', { count: account.earlier })
			: t('reports.about.first');
		if (about.kind === 'group') return `${t('reports.about.owner', { name: who })} · ${earlier}`;
		if (about.kind === 'post') return `${t('reports.about.by', { name: who })} · ${earlier}`;
		if (about.kind === 'game') return `${t('reports.about.host', { name: who })} · ${earlier}`;
		return `${t('account.you.sinceDate', { date: intl.date(account.createdAt) })} · ${earlier}`;
	});

	function hrefOf({ kind, id, account }: ReportSubject) {
		if (kind === 'group') return moderator ? undefined : resolve('/groups/[code]', { code: id });
		if (kind === 'item') return resolve('/workshop/[id]', { id });
		if (kind === 'post') return resolve('/forum/[n]', { n: id });
		if (kind === 'event') return resolve('/events/[id]', { id });
		if (kind === 'account')
			return account?.id && (`${resolve('/accounts')}#${account.id}` as ResolvedPathname);
		return moderator ? undefined : resolve('/live-games/[code]', { code: id });
	}
	const href = $derived((about && hrefOf(about)) || undefined);
</script>

{#if about}
	<div class="about" data-testid="report-about">
		<span class="face">
			{#if about.kind === 'account' && about.account}<Avatar {name} />
			{:else}<Icon name={ICONS[about.kind]} />{/if}
		</span>
		<div class="who"><strong>{name}</strong><span class="line">{line}</span></div>
		<div class="actions">
			{#if about.draft}
				<Button variant="quiet" icon="download" onclick={() => void downloadSentDraft(report.id)}
					>{t('reports.downloadDraft')}</Button
				>
			{/if}
			<!-- What only admins may open. -->
			{#if href || !moderator}
				<Button variant="quiet" icon="open" {href} disabled={!href}>
					{t(`reports.about.open.${about.kind}`)}
				</Button>
			{/if}
		</div>
	</div>
{/if}
{#if report.message}
	{@const { text, deleted, about: kind } = report.message}
	<blockquote data-testid="report-message">
		{deleted
			? t(kind === 'stream' ? 'reports.streamEnded' : 'reports.messageDeleted', { text })
			: text}
	</blockquote>
{/if}

<style>
	.about {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.face {
		display: grid;
		place-items: center;
		inline-size: 2.75rem;
		block-size: 2.75rem;
		font-size: 1.6rem;
		color: var(--heading);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: end;
	}
	.who {
		display: grid;
		overflow-wrap: anywhere;
	}
	.line {
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
	blockquote {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-inline-start: 0.2em solid var(--heading);
		font-style: italic;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
