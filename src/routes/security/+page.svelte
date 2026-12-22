<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { CHECKED, PROTECTS, RULES, type Fact } from './facts.ts';

	// How the app is kept secure and which rules it works to (Trevor, 2026-12-22: "Add page that
	// discussed security of all and compliance"). A report from here is read by the admins and its
	// sender only (PRIVATE_REPORT_KINDS).
	const checked = new Date(`${CHECKED}T00:00:00Z`).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
</script>

<svelte:head>
	<title>Security and rules · {APP_NAME}</title>
</svelte:head>

{#snippet list(facts: readonly Fact[])}
	<ul>
		{#each facts as fact (fact.name)}
			<li>
				<span class="icon"><Icon name={fact.icon} /></span>
				<div>
					<h3>{fact.name}</h3>
					<p>
						{fact.text}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in facts.ts -->
						{#if fact.link}<a href={fact.link.href}>{fact.link.text}</a>{/if}
					</p>
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

<Page title="Security and rules">
	{#snippet subtitle()}Last checked {checked}{/snippet}
	<div class="two">
		<PageSection title="What protects you" card>{@render list(PROTECTS)}</PageSection>
		<PageSection title="The rules we work to" card>{@render list(RULES)}</PageSection>
	</div>
	<div class="two">
		<PageSection title="What we don't claim" card>
			<p>
				No outside company has audited us, and we hold no certificate such as SOC 2 or ISO 27001.
				This page is our own account of what we do.
			</p>
		</PageSection>
		<PageSection title="Found a security problem?" card>
			<p>Tell us privately first, so we can fix it. Only the site's admins read it.</p>
			<Button icon="report" align="start" onclick={() => reportDialog.show({ kind: 'security' })}
				>Report a security problem</Button
			>
		</PageSection>
	</div>
</Page>

<style>
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: var(--space-4);
	}
	/* Side by side, both cards are as tall as the taller one, their content at the top. */
	.two > :global(.card) {
		grid-template-rows: auto 1fr;
	}
	.two :global(.body) {
		align-content: start;
	}
	.two :global(.body > button) {
		justify-self: start;
	}
	ul {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3);
	}
	.icon {
		color: var(--heading);
		font-size: 1.5em;
		line-height: 1;
	}
	h3 {
		margin: 0 0 0.2em;
		font-size: 1.05rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	p {
		margin: 0;
	}
</style>
