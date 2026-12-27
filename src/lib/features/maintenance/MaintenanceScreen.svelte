<script lang="ts">
	import { BRAND, STATUS_URL } from '#lib/core/brand.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import SignScreen from '#lib/features/shell/SignScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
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

<SignScreen cover testid="maintenance" heading={t('maintenance.down')}>
	{#snippet mark()}
		<img src={BRAND.icons.large} alt="" />
		<p class="name"><AppName /></p>
	{/snippet}
	<p class="back">{back}</p>
	{#if plan?.message}<p class="note">{plan.message}</p>{/if}
	{#snippet ways()}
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
	{/snippet}
	{#snippet foot()}
		<Button variant="quiet" onclick={signIn}>{t('maintenance.admin')}</Button>
	{/snippet}
</SignScreen>

<style>
	img {
		width: calc(6 * var(--u));
	}
	p {
		margin: 0;
	}
	.name {
		font-size: 1.7rem;
		line-height: calc(1.2 * var(--line-spacing));
		text-align: center;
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
	.hint,
	.found {
		font-size: 0.9rem;
		text-align: center;
	}
	.found {
		min-height: 1.5em;
	}
</style>
