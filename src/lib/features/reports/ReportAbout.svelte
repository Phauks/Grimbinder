<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import { MESSAGE_WORDS } from './message-words.ts';
	import { subjectName } from './report-subject.ts';
	import type { Report, ReportSubject, ReportSubjectKind } from './reports-protocol.ts';

	/**
	 * What a report is about, for the admins: who or what it is with a button that opens it, and
	 * the words of a reported message, which an admin can delete. They can open no chat.
	 */
	let { report, onDeleteMessage }: { report: Report; onDeleteMessage: () => void } = $props();

	const ICONS: Record<ReportSubjectKind, IconSlot> = {
		account: 'profile',
		game: 'players',
		group: 'groups',
		item: 'library',
		post: 'forum'
	};
	const about = $derived(report.about);
	const name = $derived(subjectName(report));

	/** Who answers for it, how long they have been here, and how often they were reported. */
	const line = $derived.by(() => {
		const account = about?.account;
		if (!about || !account) return t('common.none');
		const who = account.username ?? t('reports.noUsername');
		const earlier = account.earlier
			? t('reports.about.earlier', { count: account.earlier })
			: t('reports.about.first');
		if (about.kind === 'group') return `${t('reports.about.owner', { name: who })} · ${earlier}`;
		if (about.kind === 'post') return `${t('reports.about.by', { name: who })} · ${earlier}`;
		if (about.kind === 'game') return `${t('reports.about.host', { name: who })} · ${earlier}`;
		return `${t('account.you.sinceDate', { date: intl.date(account.createdAt) })} · ${earlier}`;
	});

	function hrefOf({ kind, id, account }: ReportSubject) {
		if (kind === 'group') return resolve('/groups/[code]', { code: id });
		if (kind === 'item') return resolve('/workshop/[id]', { id });
		if (kind === 'post') return resolve('/forum/[n]', { n: id });
		if (kind === 'account')
			return account && (`${resolve('/accounts')}#${account.id}` as ResolvedPathname);
		return resolve('/live-games/[code]', { code: id });
	}
	const href = $derived(about && hrefOf(about));
</script>

{#if about}
	<div class="about" data-testid="report-about">
		<span class="face">
			{#if about.kind === 'account' && about.account}<Avatar {name} />
			{:else}<Icon name={ICONS[about.kind]} />{/if}
		</span>
		<div class="who"><strong>{name}</strong><span class="line">{line}</span></div>
		<Button variant="quiet" icon="open" {href} disabled={!href}>
			{t(`reports.about.open.${about.kind}`)}
		</Button>
	</div>
{/if}
{#if report.message}
	{@const { text, deleted, about: kind = 'message' } = report.message}
	<div class="message" data-testid="report-message">
		<blockquote>{deleted ? t('reports.messageDeleted', { text }) : text}</blockquote>
		<DeleteButton
			label={t(MESSAGE_WORDS[kind].delete)}
			disabled={deleted}
			onclick={onDeleteMessage}
		/>
	</div>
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
	.who {
		display: grid;
		overflow-wrap: anywhere;
	}
	.line {
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
	.message {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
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
