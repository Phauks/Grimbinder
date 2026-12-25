<script lang="ts" module>
	const loadLog = () => import('./ErrorLogDialog.svelte');
	const loadReport = () => import('#lib/features/reports/ReportDialog.svelte');

	const loadFeedback = () => import('#lib/features/forum/FeedbackDialog.svelte');
	const loadForumRules = () => import('#lib/features/forum/ForumRules.svelte');

	/** Downloads them, for once the app is open: they must be here when something breaks. */
	export const loadErrorDialogs = () => Promise.all([loadLog(), loadReport(), loadFeedback()]);
</script>

<script lang="ts">
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { forumRules } from '#lib/features/forum/forum-rules.svelte.ts';
	import { errorLog } from './report.svelte.ts';

	// The corner card (Trevor, 2026-10-18), with the list of problems and the Report and
	// Feedback forms it and other screens open, and the forum's rules, which both ask for. Mounted once by install.ts, outside the layout.
	const latest = $derived(errorLog.entries.find((e) => e.key === errorLog.unseen[0]));
</script>

{#if latest}
	<!-- A small card over the page (no reflow, no focus steal): it never interrupts a game. -->
	<div class="notice" role="status" data-testid="error-notice">
		<Icon name="warning" />
		<p class="text">
			<strong>
				{t('errors.somethingWentWrong')}
				{#if errorLog.unseen.length > 1}<CountBadge count={errorLog.unseen.length} />{/if}
			</strong>
			<span>{latest.message}</span>
		</p>
		<Button variant="quiet" onclick={() => errorLog.showDetails()}>{t('errors.details')}</Button>
		<IconButton icon="close" label={t('errors.dismiss')} onclick={() => errorLog.dismiss()} />
	</div>
{/if}

<LazyDialog load={loadLog} bind:open={errorLog.open} />
<LazyDialog load={loadReport} bind:open={reportDialog.open} />
<LazyDialog load={loadFeedback} bind:open={reportDialog.asking} />
<LazyDialog load={loadForumRules} bind:open={forumRules.open} />

<style>
	.notice {
		position: fixed;
		/* Bottom-left on wide screens, top on phones: the update card and toasts use the bottom. */
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		left: max(var(--space-3), env(safe-area-inset-left));
		z-index: var(--z-toast);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: min(calc(24 * var(--u)), calc(100vw - 2 * var(--space-3)));
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-left: 4px solid var(--danger-edge);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: var(--shadow);
	}
	@media (max-width: 40rem) {
		.notice {
			top: calc(var(--space-3) + env(safe-area-inset-top));
			bottom: auto;
		}
	}
	.text {
		display: grid;
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: 0.85rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.text span {
		overflow: hidden;
		color: var(--on-surface-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
