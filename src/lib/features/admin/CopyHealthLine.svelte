<script lang="ts">
	import type { Snippet } from 'svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { adminStatus } from './admin-status.svelte.ts';

	/**
	 * Whether the nightly copy worked, over the copies: always there, so nothing moves when one
	 * fails. `children` is the button that takes a copy now.
	 */
	let { children }: { children: Snippet } = $props();

	const copies = $derived(adminStatus.current?.copies);
	const bad = $derived(copies !== undefined && copies.health !== 'ok');
	const time = (ms: number) => intl.date(ms, { dateStyle: 'medium', timeStyle: 'short' });
	const title = $derived(copies ? t(`server.copies.${copies.health}`) : t('server.copies.unknown'));
	const detail = $derived.by(() => {
		if (!copies) return t('server.copies.unknownDetail');
		const { health, newest, lastFull } = copies;
		if (health === 'ok' && newest)
			return t('server.copies.okDetail', { date: time(newest.at), count: newest.accounts });
		const full = lastFull
			? t('server.copies.lastFull', { date: time(lastFull) })
			: t('server.copies.noFull');
		if (health === 'part' && newest) {
			const count = newest.accounts + newest.failed;
			return `${t('server.copies.partDetail', { failed: newest.failed, count })} ${full}`;
		}
		return `${t('server.copies.lateDetail')} ${full}`;
	});
</script>

<div class="box">
	<div class="line" class:bad data-testid="copy-health">
		<span class="icon"><Icon name={bad ? 'warning' : copies ? 'check' : 'info'} /></span>
		<div class="words">
			<strong>{title}</strong>
			<p>{detail}</p>
		</div>
		<div class="end">{@render children()}</div>
	</div>
</div>

<style>
	.box {
		container-type: inline-size;
	}
	.line {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border-radius: var(--radius-md);
		border-inline-start: 0.3rem solid transparent;
		background: var(--surface-raised);
	}
	.bad {
		border-inline-start-color: var(--danger);
	}
	.icon {
		display: grid;
		font-size: 1.6rem;
		color: var(--heading);
	}
	/* Room for the longest state, so a new copy never moves the list. */
	.words {
		min-block-size: 3lh;
		align-content: center;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	@container (max-width: 36rem) {
		.line {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.words {
			min-block-size: 4lh;
		}
		.end {
			grid-column: 1 / -1;
			display: grid;
		}
	}
</style>
