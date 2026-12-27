<script lang="ts">
	import { onMount } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import { bareCode, readCode, type PromoLook, type PromoUsed } from '#lib/core/promo/promo.ts';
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
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { lookAtCode, refusalOf, useCode } from './codes-api.ts';
	import GiftPanel from './GiftPanel.svelte';
	import { refusalWords } from './reward-words.ts';

	/**
	 * Where anyone types a code from a card or an event (plan M216; Trevor, 2026-12-27: "Will need
	 * a place users can put it in. Also a way that a link could put it in for them"). A link's code
	 * is after the `#`, so it stays through signing in, and is looked up but never used until the
	 * person presses the button.
	 */
	let code = $state('');
	let look = $state.raw<PromoLook>();
	/** What they got just now, over what they had got before. */
	let used = $state.raw<PromoUsed>();
	let choice = $state<number>();
	let busy = $state(false);

	const got = $derived(used ?? look?.mine);
	const gift = $derived(look?.gift);
	const again = $derived(got?.results.some(triesAgain) ?? false);
	const signedIn = $derived(account.status === 'signed-in');
	/** Signed out, an age or a plan isn't known yet; signed in, being 18 is asked for on use. */
	const refusal = $derived(
		look?.refusal && look.refusal !== 'age' && look.refusal !== 'choose' ? look.refusal : undefined
	);
	const needsChoice = $derived(!!gift?.choose && choice === undefined);

	function typed(): void {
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

	async function check(): Promise<void> {
		const asked = code;
		const found = readCode(asked) ? await lookAtCode(asked) : { refusal: 'unknown' as const };
		if (code === asked) look = found;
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
		try {
			used = await useCode(code, choice);
		} catch (e) {
			const why = refusalOf<NonNullable<PromoLook['refusal']>>(e);
			if (!why) throw e;
			look = { ...look, refusal: why };
			return;
		}
		await addItems(used);
		void account.refresh();
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		if (!gift) void doing(t('codes.lookFailed'), check);
		else if (!refusal && !needsChoice && (!got || again)) void doing(t('codes.failed'), getIt);
	}

	function openLink(): void {
		const linked = bareCode(decodeURIComponent(location.hash.slice(1)));
		if (!linked || linked === bareCode(code)) return;
		code = linked;
		typed();
		void doing(t('codes.lookFailed'), async () => {
			await account.checked();
			await check();
		});
	}
	onMount(openLink);
</script>

<svelte:window onhashchange={openLink} />

<Page title={t('codes.use')}>
	<form class="use" onsubmit={submit}>
		<TextField
			label={t('codes.code')}
			bind:value={code}
			oninput={typed}
			disabled={busy}
			autocomplete="off"
			spellcheck={false}
			enterkeyhint="go"
			maxlength={60}
			plain
			testid="use-code"
		/>
		{#if gift && got}
			<GiftPanel
				heading={gift.words.doneHeading}
				message={gift.words.doneMessage}
				rewards={got.rewards}
				results={got.results}
				shownMark={playerSettings.current.showMark}
				onShowMark={(word) => playerSettings.update({ showMark: word })}
			/>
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
		{:else}
			<div class="empty"><NoneState icon="gift" text={t('codes.none')} fill /></div>
		{/if}
		<p class="why" role="status">
			{#if look && refusal && !got}{refusalWords(refusal, gift)}{/if}
		</p>
		{#if got && !again}
			{#if gift?.words.link}
				<Button variant="accent" href={gift.words.path as ResolvedPathname}
					>{gift.words.link}</Button
				>
			{/if}
		{:else}
			<Button
				type="submit"
				variant="accent"
				disabled={busy || !code.trim() || !!refusal || (signedIn && !!gift && needsChoice)}
			>
				{#if !gift}{t('codes.check')}
				{:else if !signedIn}{t('codes.signIn')}
				{:else if again}{t('codes.again')}
				{:else}{gift.words.button}{/if}
			</Button>
		{/if}
	</form>
</Page>

<style>
	.use {
		display: grid;
		gap: var(--space-4);
		width: 100%;
		max-width: 26rem;
		margin-inline: auto;
		padding-block: var(--space-4);
	}
	.empty {
		display: grid;
		min-height: 14rem;
	}
	/* Keeps its line, so the button never moves when a refusal is said. */
	.why {
		min-height: 1.5em;
		margin: 0;
		text-align: center;
	}
</style>
