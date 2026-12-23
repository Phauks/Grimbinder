<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import AdultRow from '#lib/features/account/AdultRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';

	// Every age rule in one place (Trevor, 2026-12-22: "a consolidated space to identify age
	// requirements", its own page, option A). A part of the app that isn't live yet gets its row
	// when it is: being recorded and paying (core/ages.ts has their ages already).
	const RULES = [
		{
			age: AGES.account,
			name: 'Make an account',
			text: 'Friends, groups and publishing in the Workshop come with it.'
		},
		{
			age: AGES.call,
			name: 'Join a call',
			text: 'Voice and video with people you know, with or without an account.'
		},
		{
			age: AGES['public-games'],
			name: 'Public games',
			text: 'Listing or joining one, because you may not know the others.'
		},
		{
			age: AGES['profile-links'],
			name: 'Show your links to everyone',
			text: 'The links on your profile. Your friends see them at any age.'
		},
		{
			age: AGES['profile-flags'],
			name: 'Show your flags to everyone',
			text: 'The flags on your profile. Your friends can see them at any age, if you like.'
		}
	];
</script>

<svelte:head>
	<title>Age requirements · {APP_NAME}</title>
</svelte:head>

<Page title="Age requirements">
	<div class="columns">
		<PageSection title="How old you must be" card>
			<ul class="rules">
				{#each RULES as rule (rule.name)}
					<li>
						<span class="age">{rule.age}<small>or over</small></span>
						<div>
							<h3>{rule.name}</h3>
							<p>{rule.text}</p>
						</div>
					</li>
				{/each}
			</ul>
		</PageSection>
		<div class="side">
			<PageSection title="Your account" card>
				{#if account.user}
					<AdultRow user={account.user} />
				{:else}
					<p><a href={resolve('/account')}>Sign in</a> to see or change your answer.</p>
				{/if}
			</PageSection>
			<PageSection title="If you're younger" card>
				<ul class="younger">
					<li>
						<strong>Under {AGES.account}:</strong> play at a table with a parent or guardian. No account
						and no calls.
					</li>
					<li>
						<strong>{AGES.account} to 15:</strong> some European countries ask a parent to agree before
						you turn on a microphone or camera. If yours does, ask first.
					</li>
				</ul>
			</PageSection>
			<PageSection title="What we keep" card>
				<p>
					Your yes and its date, asked once. Never your birthday, and we ask for no proof. Without
					an account, your yes stays on your device.
				</p>
			</PageSection>
		</div>
	</div>
</Page>

<style>
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		align-items: start;
		gap: var(--space-4);
	}
	.side {
		display: grid;
		gap: var(--space-4);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rules li {
		display: grid;
		grid-template-columns: 4.6rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-3) 0;
	}
	.rules li + li {
		border-top: 1px solid var(--border); /* px-ok: a hairline */
	}
	.rules li:first-child {
		padding-top: 0;
	}
	.rules li:last-child {
		padding-bottom: 0;
	}
	.age {
		display: grid;
		justify-items: center;
		color: var(--heading);
		font-size: 1.9rem;
		font-weight: 700;
		line-height: 1;
	}
	small {
		margin-top: 0.3em;
		font-size: 0.8rem;
		font-weight: var(--text-weight);
	}
	h3 {
		margin: 0 0 0.15em;
		font-size: 1.05rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	p {
		margin: 0;
	}
	.younger {
		gap: var(--space-3);
	}
</style>
