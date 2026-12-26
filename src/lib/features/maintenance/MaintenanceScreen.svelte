<script lang="ts">
	import { BRAND, STATUS_URL } from '#lib/core/brand.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { clock } from './clock.ts';
	import { maintenance } from './maintenance.svelte.ts';

	const plan = $derived(maintenance.plan);
	let now = $state(Date.now());
	let asking = $state(false);
	/** What the last Try again found, in a line kept for it. */
	let found = $state('');

	const back = $derived(
		plan?.backAt === undefined
			? t('maintenance.backUnknown')
			: plan.backAt < now
				? t('maintenance.backLate')
				: t('maintenance.back', { time: clock(plan.backAt) })
	);

	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 30_000);
		return () => {
			clearInterval(timer);
			// Open again: a page that was refused what it loads at the start starts over.
			if (!maintenance.plan && maintenance.closedAtStart) location.reload();
		};
	});

	async function again() {
		asking = true;
		found = '';
		const answered = await maintenance.ask();
		now = Date.now();
		asking = false;
		found = t(answered ? 'maintenance.stillDown' : 'maintenance.noAnswer');
	}

	function signIn() {
		maintenance.see('screen');
		void ensureSignedIn(t('maintenance.adminReason'));
	}
</script>

<div class="screen" role="region" aria-labelledby="maintenance-title" data-testid="maintenance">
	<div class="page" {@attach moreGlow}>
		<div class="column">
			<img src={BRAND.icons.large} alt="" />
			<p class="name"><AppName /></p>
			<div class="words">
				<h1 id="maintenance-title">{t('maintenance.down')}</h1>
				<p class="back">{back}</p>
				{#if plan?.message}<p class="note">{plan.message}</p>{/if}
			</div>
			<div class="go">
				<Button variant="accent" icon="refresh" disabled={asking} onclick={again}
					>{t('maintenance.again')}</Button
				>
				<p class="found" role="status">{found}</p>
				<Button data-way-back onclick={() => maintenance.see('screen')}
					>{t('maintenance.offline')}</Button
				>
				<p class="hint">{t('maintenance.offlineHelp')}</p>
				<a class="status" href={STATUS_URL} target="_blank" rel="external noopener"
					>{t('maintenance.status')}</a
				>
			</div>
		</div>
		<Button variant="quiet" onclick={signIn}>{t('maintenance.admin')}</Button>
	</div>
</div>

<style>
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		background: radial-gradient(circle at 50% 40%, var(--surface-raised), var(--surface) 70%);
		color: var(--on-surface);
		/* A dialog open beneath turns the rest of the page's presses off. */
		pointer-events: auto;
	}
	.page {
		display: grid;
		height: 100%;
		grid-template-rows: 1fr auto;
		justify-items: center;
		gap: var(--space-4);
		overflow-y: auto;
		padding: max(var(--space-5), env(safe-area-inset-top)) var(--space-5)
			max(var(--space-5), env(safe-area-inset-bottom));
	}
	.column {
		display: grid;
		align-self: center;
		justify-items: center;
		gap: var(--space-5);
		width: min(100%, calc(26 * var(--u)));
	}
	img {
		width: calc(6 * var(--u));
	}
	p,
	h1 {
		margin: 0;
	}
	.name {
		font-size: 1.7rem;
		line-height: calc(1.2 * var(--line-spacing));
		text-align: center;
	}
	.words {
		display: grid;
		gap: var(--space-2);
		width: 100%;
		overflow-wrap: anywhere;
		text-align: center;
	}
	h1 {
		color: var(--heading);
		font-size: 1.5rem;
		text-wrap: balance;
	}
	.back {
		font-size: 1.1rem;
	}
	.status {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: var(--heading);
		font-size: 0.9rem;
	}
	.note,
	.hint,
	.found {
		color: var(--on-surface-muted);
		text-wrap: balance;
	}
	.note {
		white-space: pre-line;
	}
	.go {
		display: grid;
		gap: var(--space-2);
		width: min(100%, calc(17 * var(--u)));
	}
	.hint,
	.found {
		font-size: 0.9rem;
		text-align: center;
	}
	.found {
		min-height: 1.5em;
	}
</style>
