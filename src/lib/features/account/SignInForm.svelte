<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { BRAND } from '#lib/core/brand.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import { AccountApiError, accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import { withPrivacyConsent } from './privacy-consent.svelte.ts';
	import {
		checkPassword,
		cleanEmail,
		CODE_LENGTH,
		normaliseCode,
		normaliseUsername,
		PASSWORD_MAX,
		PASSWORD_MIN,
		PRIVACY_VERSION,
		USERNAME_MAX,
		USERNAME_MIN
	} from './account-protocol.ts';

	/**
	 * Signing in, one question at a time (Trevor, 2026-12-18: "a single button for an email, you
	 * click next, and it tells you to register or gives you login options"). The email comes
	 * first; then a known address picks a code or its password, and a new one picks a username
	 * (Trevor, 2026-12-22) and a password (Trevor, 2026-12-23), accepts the Privacy policy and gets
	 * a code that makes the account. The code signs in as soon as its last digit is typed. A forgotten password is replaced in Account settings once signed in.
	 */
	interface Props {
		/** A message from outside the form, such as a sign-in link that didn't work. */
		notice?: string;
		/** Inside a sheet or a card that has its own frame and title: no wordmark or card. */
		bare?: boolean;
		/** What the screen that asks needs an account for. */
		reason?: string;
	}

	let { notice = '', bare = false, reason }: Props = $props();

	type Step = 'email' | 'options' | 'new' | 'code' | 'password';
	let step = $state<Step>('email');
	let email = $state('');
	/** The address the later steps are about, as the server knows it. */
	let address = $state('');
	let hasPassword = $state(false);
	/** The code makes the account, with the Privacy policy already accepted. */
	let creating = $state(false);
	let accepted = $state(false);
	let username = $state('');
	const validUsername = $derived(normaliseUsername(username));
	let password = $state('');
	const validPassword = $derived(checkPassword(password));
	/** Off: the session ends when the browser closes, or after a while unused. */
	let remember = $state(true);
	let code = $state('');
	let previewCode = $state<string | undefined>(undefined);
	let error = $state('');
	/** The error is about the username, which says it under its own field. */
	let badUsername = $state(false);
	let busy = $state(false);

	/** Seconds until another code may be asked for. */
	const RESEND_AFTER_S = 45;
	let resendIn = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;
	onDestroy(() => clearInterval(timer));

	const id = $props.id();
	const unavailable = $derived(account.delivery === 'unavailable');
	const titles = $derived<Record<Step, string>>({
		email: t('account.signIn.orUp'),
		options: t('account.signIn.welcomeBack'),
		new: t('account.signIn.createTitle'),
		code: t('account.signIn.codeTitle'),
		password: t('account.signIn.passwordTitle')
	});

	/** The preview line, split around the code so the code can be bold. */
	const previewLine = $derived.by(() => {
		if (!previewCode) return undefined;
		const [before, ...after] = t('account.signIn.previewCode', { code: previewCode }).split(
			previewCode
		);
		return { before, after: after.join(previewCode) };
	});

	async function run(action: () => Promise<void>): Promise<void> {
		busy = true;
		error = '';
		badUsername = false;
		try {
			await action();
		} catch (e) {
			badUsername = e instanceof AccountApiError && e.status === 409;
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	function next(event?: SubmitEvent): void {
		event?.preventDefault();
		const typed = cleanEmail(email);
		if (!typed) {
			error = t('account.signIn.badEmail');
			return;
		}
		void run(async () => {
			const found = await accountApi.lookup(typed);
			address = typed;
			hasPassword = found.password;
			accepted = false;
			step = found.account ? 'options' : 'new';
		});
	}

	function countDown(): void {
		clearInterval(timer);
		resendIn = RESEND_AFTER_S;
		timer = setInterval(() => {
			resendIn = Math.max(0, resendIn - 1);
			if (resendIn === 0) clearInterval(timer);
		}, 1000);
	}

	/** Emails a code; `create` makes the account when it is typed. */
	function send(create: boolean): void {
		void run(async () => {
			const sent = await accountApi.start(
				address,
				create && validUsername && validPassword
					? { username: validUsername, password: validPassword }
					: undefined
			);
			creating = create;
			previewCode = sent.preview?.code;
			code = '';
			step = 'code';
			countDown();
		});
	}

	function create(event: SubmitEvent): void {
		event.preventDefault();
		if (validUsername && validPassword && accepted) send(true);
	}

	function verify(event?: SubmitEvent): void {
		event?.preventDefault();
		const typed = normaliseCode(code);
		if (!typed) {
			error = t('account.signIn.badCode', { length: CODE_LENGTH });
			return;
		}
		void run(async () => {
			const session = await withPrivacyConsent(
				(ok) =>
					accountApi.verifyCode(address, typed, remember, creating ? validPassword : undefined, ok),
				creating ? PRIVACY_VERSION : undefined
			);
			account.signedIn(session);
			if (!creating || session.user?.username === validUsername) return;
			// The username was free when the code was sent, and is someone else's by now. Any other
			// name is an account made since, on another device: it keeps its own password too.
			toast(
				t(
					session.user?.username === null
						? 'account.signIn.usernameGone'
						: 'account.signIn.passwordKept'
				)
			);
		});
	}

	function signInWithPassword(event?: SubmitEvent): void {
		event?.preventDefault();
		void run(async () =>
			account.signedIn(
				await withPrivacyConsent((ok) =>
					accountApi.signInWithPassword(address, password, remember, ok)
				)
			)
		);
	}

	/** Back to the email, keeping what was typed. */
	function changeEmail(): void {
		step = 'email';
		error = '';
		password = '';
		previewCode = undefined;
	}
</script>

{#snippet who()}
	<div class="who">
		<Icon name="account" />
		<span class="address" data-testid="sign-in-address">{address}</span>
		<Button
			variant="quiet"
			onclick={changeEmail}
			disabled={busy}
			aria-label={t('account.signIn.changeEmail')}>{t('account.signIn.change')}</Button
		>
	</div>
{/snippet}

<!-- Never shown: tells a password manager which address the password below it is for. -->
{#snippet passwordFor()}
	<input type="email" autocomplete="username" value={address} readonly hidden />
{/snippet}

{#snippet keepSignedIn()}
	<Toggle
		label={t('account.signIn.remember')}
		checked={remember}
		onChange={(on) => (remember = on)}
		disabled={busy}
	/>
{/snippet}

<div class="auth" class:bare data-testid="sign-in">
	{#if !bare}
		<div class="brand">
			<img src={BRAND.icons.small} alt="" />
			<AppName />
		</div>
	{/if}
	<h2 class:hidden={bare && step === 'email'}>{titles[step]}</h2>

	{#if step === 'email'}
		{#if reason}<p class="lead">{reason}</p>{/if}
		<form onsubmit={next}>
			<TextField
				plain
				label={t('account.signIn.email')}
				bind:value={email}
				type="email"
				inputmode="email"
				autocomplete="email"
				enterkeyhint="next"
				required
				disabled={unavailable || busy}
			/>
			<div class="main">
				<Button type="submit" variant="accent" disabled={unavailable || busy}
					>{t('account.signIn.next')}</Button
				>
			</div>
		</form>
	{:else if step === 'options'}
		{@render who()}
		<div class="choices">
			<Button align="start" icon="messages" onclick={() => send(false)} disabled={busy}
				>{t('account.signIn.emailCode')}</Button
			>
			{#if hasPassword}
				<Button align="start" icon="lock" onclick={() => (step = 'password')} disabled={busy}
					>{t('account.signIn.usePassword')}</Button
				>
			{/if}
		</div>
		{@render keepSignedIn()}
	{:else if step === 'new'}
		{@render who()}
		<p class="lead">{t('account.signIn.noAccount')}</p>
		<form onsubmit={create}>
			{@render passwordFor()}
			<div>
				<!-- Not autocomplete="username": browsers would fill in the email. -->
				<TextField
					plain
					label={t('account.username.label')}
					bind:value={username}
					maxlength={USERNAME_MAX}
					autocomplete="nickname"
					spellcheck={false}
					invalid={username.trim() !== '' && !validUsername}
					disabled={busy}
				/>
				<!-- This step's errors take the rules' place: under the button they are off a phone's screen. -->
				<p class="rules" class:wrong={badUsername} role="status">
					{badUsername
						? error
						: t('account.username.rules', { min: USERNAME_MIN, max: USERNAME_MAX })}
				</p>
			</div>
			<div>
				<TextField
					plain
					label={t('account.signIn.password')}
					bind:value={password}
					type="password"
					autocomplete="new-password"
					maxlength={PASSWORD_MAX * 2}
					invalid={password !== '' && !validPassword}
					disabled={busy}
				/>
				<p class="rules" class:wrong={error !== '' && !badUsername} role="status">
					{(!badUsername && error) ||
						t('account.signIn.passwordRules', { min: PASSWORD_MIN, max: PASSWORD_MAX })}
				</p>
			</div>
			<div class="consent">
				<Toggle
					label={t('account.privacy.accept', { age: AGES.account })}
					checked={accepted}
					onChange={(on) => (accepted = on)}
					disabled={busy}
				/>
				<div class="links">
					<a href={resolve('/terms')} target="_blank" rel="noopener"
						>{t('account.privacy.readTerms')}</a
					>
					<a href={resolve('/privacy')} target="_blank" rel="noopener"
						>{t('account.privacy.read')}</a
					>
					<a href={resolve('/ages')} target="_blank" rel="noopener">{t('shell.ages')}</a>
				</div>
			</div>
			{@render keepSignedIn()}
			<div class="main">
				<Button
					type="submit"
					variant="accent"
					disabled={!validUsername || !validPassword || !accepted || busy}
					>{t('account.signIn.create')}</Button
				>
			</div>
		</form>
	{:else if step === 'code'}
		<form onsubmit={verify}>
			<label class="lead" for="{id}-code">
				{t('account.signIn.codeSentTo', { email: shownEmail(address) })}
			</label>
			<div class="code">
				<CodeField
					id="{id}-code"
					bind:value={code}
					length={CODE_LENGTH}
					group={3}
					large
					oneTimeCode
					clearLabel={t('account.signIn.clearCode')}
					oncomplete={() => verify()}
				/>
			</div>
			<p class="note" data-testid="preview-code">
				{#if previewLine}
					{previewLine.before}<strong>{previewCode}</strong>{previewLine.after}
				{:else}
					{t('account.signIn.checkEmail')}
				{/if}
			</p>
			<div class="row">
				<Button variant="quiet" onclick={changeEmail} disabled={busy}
					>{t('account.signIn.changeEmail')}</Button
				>
				<Button variant="quiet" onclick={() => send(creating)} disabled={busy || resendIn > 0}
					>{resendIn > 0
						? t('account.signIn.resendIn', {
								time: `0:${String(resendIn).padStart(2, '0')}`
							})
						: t('account.signIn.resend')}</Button
				>
			</div>
		</form>
	{:else}
		{@render who()}
		<form onsubmit={signInWithPassword}>
			{@render passwordFor()}
			<TextField
				plain
				label={t('account.signIn.password')}
				bind:value={password}
				type="password"
				autocomplete="current-password"
				enterkeyhint="go"
				required
				disabled={busy}
			/>
			{@render keepSignedIn()}
			<div class="main">
				<Button type="submit" variant="accent" disabled={busy}>{t('account.signIn.submit')}</Button>
			</div>
			<div class="row center">
				<Button variant="quiet" onclick={() => send(false)} disabled={busy}
					>{t('account.signIn.forgot')}</Button
				>
			</div>
		</form>
	{/if}
	<!-- Always there, so an error never moves what is above it. -->
	<p class="error" role="status">
		{unavailable && step === 'email'
			? t('account.signIn.unavailable')
			: step === 'new'
				? ''
				: error || notice}
	</p>
</div>

<style>
	.auth {
		display: grid;
		gap: var(--space-3);
		inline-size: 100%;
		max-inline-size: 26rem;
		justify-self: center;
		margin-block-start: clamp(var(--space-2), 6vh, calc(8 * var(--u)));
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: calc(var(--card-radius) * 1.6);
		background: var(--card-background);
		box-sizing: border-box;
	}
	.auth.bare {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		justify-self: stretch;
		/* A sheet's whole width; in a page's card on a laptop, no wider than a form reads. */
		max-inline-size: 36rem;
	}
	form {
		display: grid;
		gap: var(--space-3);
	}
	.brand {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		--logo-height: calc(3 * var(--u));
		font-size: 1.25rem;
	}
	.brand img {
		inline-size: 2.25em;
		block-size: 2.25em;
		border-radius: 22%;
	}
	h2 {
		margin: 0;
		text-align: center;
		font-size: 1.5rem;
		line-height: calc(1.2 * var(--line-spacing));
	}
	h2.hidden {
		display: none;
	}
	p {
		margin: 0;
	}
	.lead {
		text-align: center;
		font-family: var(--font-account);
		line-height: calc(1.45 * var(--line-spacing));
		overflow-wrap: anywhere;
	}
	.address {
		flex: 1;
		min-inline-size: 0;
		font-family: var(--font-account);
		overflow-wrap: anywhere;
	}
	/* The email as one quiet pill, with its way back to change it. */
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border: var(--card-border);
		border-radius: 999rem; /* px-ok: a pill's ends are round at any size */
		background: var(--surface-selected);
	}
	.main :global(.button),
	.choices :global(.button) {
		inline-size: 100%;
		min-block-size: calc(3.5 * var(--u));
	}
	.choices {
		display: grid;
		gap: var(--space-2);
	}
	.rules {
		margin-block-start: var(--space-1);
		min-block-size: 2lh;
		color: var(--on-surface-muted);
	}
	.rules.wrong {
		color: var(--evil-text);
	}
	.consent {
		display: grid;
		gap: var(--space-1);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space-4);
	}
	.links a {
		color: var(--heading);
	}
	.code {
		display: grid;
	}
	.note {
		min-block-size: 2lh;
		text-align: center;
		color: var(--on-surface-muted);
		font-family: var(--font-account);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.row.center {
		justify-content: center;
	}
	.error {
		min-block-size: 1lh;
		text-align: center;
		color: var(--evil-text);
		font-family: var(--font-account);
		overflow-wrap: anywhere;
	}
</style>
