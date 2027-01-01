<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { inSampleFrame } from '#lib/features/room/host-storage.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { announce } from '#lib/ui/announce.svelte.ts';
	import { overlayNow } from '#lib/ui/overlay-open.svelte.ts';
	import { swipe } from '#lib/ui/swipe.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { noteAccount, noteOpened } from './moments.ts';
	import SurveyCard from './SurveyCard.svelte';
	import { giftWords } from './survey-words.ts';
	import { surveys, thisDevice } from './surveys.svelte.ts';

	/**
	 * The survey this device shows, in the corner of whichever page the person is on. It goes by
	 * itself: after a while with nothing pressed, sooner once it has only a thank you left to say,
	 * and at once when a game or anything else needs the screen. One that was closed waits in the
	 * Feedback window until its last day.
	 */
	interface Props {
		/** Nothing else covers the page, and no game or call is going on. */
		clear: boolean;
	}
	let { clear }: Props = $props();

	/** Between looks at whether one is due. */
	const LOOK_MS = 1000;
	/** Long enough on a page to have seen it first. */
	const SETTLE_SECONDS = 4;
	/** With nothing pressed, the card goes after this long. */
	const LEFT_ALONE_MS = 20_000;
	/** Once the first question is answered, or with a gift on it. */
	const ANSWERED_MS = 10_000;
	/** Part of the way through the other questions, which they asked for. */
	const GOING_ON_MS = 60_000;
	/** With only thanks left to say. */
	const THANKS_MS = 4000;

	/** The Features page's frame shows a sample of one on the FAQ, and keeps nothing. */
	const sample = inSampleFrame();
	if (!sample) noteOpened();

	const path = $derived(page.url.pathname);
	let since = Date.now();
	$effect(() => {
		void path;
		since = Date.now();
	});

	$effect(() => {
		surveys.clear = clear;
		if (!clear) surveys.close();
	});
	$effect(() => {
		void path;
		if (account.status !== 'checking' && clear) void surveys.load();
	});

	const OPEN_LIST = ['menu', 'select', 'combobox', 'popover']
		.map((scope) => `[data-scope='${scope}'][data-part='content'][data-state='open']`)
		.join();
	/** A dialog or menu is open, whose own buttons come first. */
	const busy = () =>
		document.visibilityState !== 'visible' || overlayNow() || !!document.querySelector(OPEN_LIST);

	$effect(() => {
		if (!clear || !surveys.any || surveys.showing) return;
		const at = path;
		const timer = setInterval(() => {
			const seconds = Math.floor((Date.now() - since) / 1000);
			if (seconds < SETTLE_SECONDS || busy()) return;
			surveys.check({
				signedIn: account.status === 'signed-in',
				pro: account.pro,
				admin: account.admin,
				adult: account.user?.adult === true,
				device: thisDevice() === 'computer' ? 'computer' : 'hand',
				page: at === resolve('/') ? '/' : at,
				seconds
			});
		}, LOOK_MS);
		return () => clearInterval(timer);
	});

	// A gift that waited for them to sign in; and an account just made, which a survey can follow.
	const user = $derived(account.user?.id);
	$effect(() => {
		if (!user) return;
		untrack(() => {
			noteAccount(account.user?.createdAt ?? 0);
			void surveys.claimWaiting().then((gifts) => {
				for (const { rewards } of gifts) toast(t('surveys.gotGift', { gift: giftWords(rewards) }));
			});
		});
	});

	const survey = $derived(surveys.showing);
	const mine = $derived(survey && surveys.mine(survey.id));

	/** Bumped by every press and key on the card, which start its time again. */
	let touched = $state(0);
	let stage = $state<'new' | 'answered' | 'going' | 'ended'>('new');
	let pointedAt = $state(false);
	let card = $state<HTMLElement>();
	$effect.pre(() => {
		stage = 'new';
		pointedAt = false;
		if (survey) untrack(() => announce(`${t('surveys.card')}: ${survey.questions[0].ask}`));
	});
	$effect(() => {
		if (!survey || pointedAt || surveys.gift.state === 'coming') return;
		void touched;
		const nothingLeft = stage === 'ended' && surveys.gift.state === 'none';
		const waits = {
			new: LEFT_ALONE_MS,
			answered: ANSWERED_MS,
			going: GOING_ON_MS,
			ended: ANSWERED_MS
		};
		const timer = setTimeout(
			() => {
				// Someone on it with a keyboard isn't done with it; leaving it starts the time again.
				if (!card?.querySelector(':focus-visible:not(h2)')) surveys.close();
			},
			nothingLeft ? THANKS_MS : waits[stage]
		);
		return () => clearTimeout(timer);
	});

	function key(event: KeyboardEvent): void {
		if (event.key === 'Escape' && survey && !event.defaultPrevented && !busy()) surveys.close();
	}

	async function signIn(): Promise<void> {
		// The card goes while the sign-in page is up; once signed in, the gift comes by itself.
		await ensureSignedIn(t('surveys.signInReason'));
	}
</script>

<svelte:window onkeydown={key} />

{#if sample && path === resolve('/faq')}
	<div class="here">
		{#await import('#lib/features/showcase/samples/SampleSurvey.svelte') then { default: SampleSurvey }}<SampleSurvey
			/>{/await}
	</div>
{:else if survey}
	{#key survey.id}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="here"
			{@attach swipe(() => surveys.close())}
			bind:this={card}
			onpointerenter={(e) => (pointedAt = e.pointerType === 'mouse')}
			onpointerleave={() => (pointedAt = false)}
			onfocusin={() => touched++}
			onfocusout={() => touched++}
			oninput={() => touched++}
			onclick={() => touched++}
			onkeydown={() => touched++}
		>
			<SurveyCard
				{survey}
				start={mine?.answers}
				finished={mine?.done}
				gift={surveys.gift}
				signedIn={account.status === 'signed-in'}
				shownMark={playerSettings.current.showMark}
				onAnswer={(answers, done, back) => {
					if (stage === 'new') stage = 'answered';
					surveys.answer(answers, done, back);
				}}
				onEnd={() => (stage = 'ended')}
				onMore={() => (stage = 'going')}
				onClose={() => surveys.close()}
				onSignIn={() => void signIn()}
				onRetry={() => void surveys.claim()}
				onShowMark={(word) => playerSettings.update({ showMark: word })}
			/>
		</div>
	{/key}
{/if}

<style>
	/* A small card in the corner, over the page: it never moves what is under it. */
	.here {
		position: fixed;
		right: max(var(--space-3), env(safe-area-inset-right));
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		z-index: var(--z-banner);
		inline-size: min(19rem, calc(100vw - 2 * var(--space-3)));
		border-radius: var(--card-radius);
		box-shadow: var(--shadow);
		touch-action: pan-y;
	}
</style>
