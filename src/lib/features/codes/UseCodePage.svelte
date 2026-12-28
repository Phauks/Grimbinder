<script lang="ts">
	import { onMount } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import {
		bareCode,
		PROMO_LENGTH,
		readCode,
		type PromoLook,
		type PromoUsed
	} from '#lib/core/promo/promo.ts';
	import { triesAgain } from '#lib/core/promo/rewards.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
	import { libraryVersion } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { addWithNeeds } from '#lib/features/workshop/workshop-updates.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CodeOrigins from './CodeOrigins.svelte';
	import { lookAtCode, refusalOf, useCode } from './codes-api.ts';
	import GiftPanel from './GiftPanel.svelte';
	import { refusalWords } from './reward-words.ts';

	/**
	 * Where anyone types a code from a card or an event (plan M216; Trevor, 2026-12-27: "Will need
	 * a place users can put it in. Also a way that a link could put it in for them"; 2026-12-28: "a
	 * simple page that explains how you may have gotten a code, and how to input it"). A link's code
	 * is after the `#`, so it stays through signing in, and is looked up but never used until the
	 * person presses the button.
	 */
	let code = $state('');
	let look = $state.raw<PromoLook>();
	/** What they got just now, over what they had got before. */
	let used = $state.raw<PromoUsed>();
	let choice = $state<number>();
	let busy = $state(false);
	let lookFailed = $state(false);
	/** The code can't be changed while it is being used. */
	let using = $state(false);

	const got = $derived(used ?? look?.mine);
	const gift = $derived(look?.gift);
	const again = $derived(got?.results.some(triesAgain) ?? false);
	const signedIn = $derived(account.status === 'signed-in');
	/** Signed out, an age or a plan isn't known yet; signed in, being 18 is asked for on use. */
	const refusal = $derived(
		look?.refusal && look.refusal !== 'age' && look.refusal !== 'choose' ? look.refusal : undefined
	);
	const needsChoice = $derived(!!gift?.choose && choice === undefined);

	function startOver(next = ''): void {
		code = next.toUpperCase();
		lookFailed = false;
		look = undefined;
		used = undefined;
		choice = undefined;
	}

	/** Runs one thing at a time, saying what went wrong. */
	async function doing(failed: string, work: () => Promise<void>): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (e) {
			toast(failed, errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** Looks again when the code was changed meanwhile. */
	async function check(): Promise<void> {
		let asked: string;
		do {
			asked = code;
			const found = readCode(asked) ? await lookAtCode(asked) : { refusal: 'unknown' as const };
			if (code === asked) look = found;
		} while (code !== asked && code.length === PROMO_LENGTH);
	}
	const lookUp = (first?: Promise<unknown>) =>
		doing(t('codes.lookFailed'), async () => {
			try {
				await first;
				await check();
			} catch (e) {
				lookFailed = true;
				throw e;
			}
		});

	function typed(next: string): void {
		startOver(next);
		if (code.length === PROMO_LENGTH) void lookUp();
	}

	/** The Workshop items a code gave go into the Library on this device, as a download does. */
	async function addItems({ rewards, results }: PromoUsed): Promise<void> {
		for (const [i, reward] of rewards.entries()) {
			if (reward.kind !== 'items' || results[i]?.state !== 'done') continue;
			for (const { id, name } of reward.items) {
				if (libraryVersion(id) !== undefined) continue;
				try {
					const page = await fetchItemPage(id);
					if (page) await addWithNeeds(page.item);
				} catch (e) {
					toast(t('codes.itemsFailed', { name }), errorMessage(e));
				}
			}
		}
	}

	async function getIt(): Promise<void> {
		if (!signedIn) {
			// Back from signing in, they see what the code gives them and press the button again.
			if (await ensureSignedIn(t('codes.signInReason'))) await check();
			return;
		}
		if (look?.refusal === 'age' && !(await ensureAdult('code'))) return;
		using = true;
		try {
			used = await useCode(code, choice);
		} catch (e) {
			const why = refusalOf<NonNullable<PromoLook['refusal']>>(e);
			if (!why) throw e;
			look = { ...look, refusal: why };
			return;
		} finally {
			using = false;
		}
		await addItems(used);
		void account.refresh();
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		if (!code) return;
		if (!gift) void lookUp();
		else if (!refusal && !needsChoice && (!got || again)) void doing(t('codes.failed'), getIt);
	}

	function openLink(): void {
		const linked = bareCode(decodeURIComponent(location.hash.slice(1)));
		if (!linked || linked === bareCode(code)) return;
		startOver(linked);
		void lookUp(account.checked());
	}
	onMount(openLink);
</script>

<svelte:window onhashchange={openLink} />

<Page title={t('codes.use')}>
	<form class="use" onsubmit={submit}>
		<div class="enter" inert={using}>
			<label for="use-code">{t('codes.yours')}</label>
			<!-- A link may hold a code from before they were all one length. -->
			<CodeField
				id="use-code"
				bind:value={() => code, typed}
				length={Math.max(PROMO_LENGTH, code.length)}
				allowed={/[A-Za-z0-9]/}
				group={4}
				inputmode="text"
				large
			/>
			<p role="status">
				{#if look && refusal && !got}{refusalWords(refusal, gift)}
				{:else}{t('codes.typeAll', { count: PROMO_LENGTH })}{/if}
			</p>
		</div>
		{#if gift && got}
			<GiftPanel
				heading={gift.words.doneHeading}
				message={gift.words.doneMessage}
				rewards={got.rewards}
				results={got.results}
				shownMark={playerSettings.current.showMark}
				onShowMark={(word) => playerSettings.update({ showMark: word })}
			/>
			{#if again}
				<Button type="submit" variant="accent" disabled={busy}>{t('codes.again')}</Button>
			{:else}
				{#if gift.words.link}
					<Button variant="accent" href={gift.words.path as ResolvedPathname}
						>{gift.words.link}</Button
					>
				{/if}
				<Button onclick={() => startOver()}>{t('codes.another')}</Button>
			{/if}
		{:else if gift}
			<GiftPanel
				heading={gift.words.heading}
				message={gift.words.message}
				rewards={gift.rewards}
				choose={gift.choose}
				{choice}
				onChoose={(picked) => (choice = picked)}
				disabled={busy || !!refusal}
			/>
			<Button
				type="submit"
				variant="accent"
				disabled={busy || !!refusal || (signedIn && needsChoice)}
				>{signedIn ? gift.words.button : t('codes.signIn')}</Button
			>
		{:else if lookFailed}
			<Button type="submit" variant="accent" disabled={busy}>{t('codes.again')}</Button>
		{:else}
			<CodeOrigins />
		{/if}
	</form>
</Page>

<style>
	.use {
		display: grid;
		gap: var(--space-4);
		width: 100%;
		max-width: 40rem;
		margin-inline: auto;
		padding-block: var(--space-4);
	}
	.enter {
		display: grid;
		gap: var(--space-2);
	}
	label {
		color: var(--heading);
		font: 600 1.35rem var(--font-heading);
	}
	p {
		min-height: 1.5em;
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
