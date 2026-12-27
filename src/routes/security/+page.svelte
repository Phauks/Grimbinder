<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import FactList from '#lib/ui/layout/FactList.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageDate from '#lib/ui/layout/PageDate.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { CHECKED, PROTECTS, RULES } from './facts.ts';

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
	<title>Security and Rules · {APP_NAME}</title>
</svelte:head>

<Page title="Security and Rules" legal>
	<Panel first>
		<PageSection title="What protects you" card><FactList facts={PROTECTS} /></PageSection>
		<PageSection title="What we don't claim" card>
			<p>
				No outside company has audited us, and we hold no certificate such as SOC 2 or ISO 27001.
				This page is our own account of what we do.
			</p>
		</PageSection>
		{#snippet second()}
			<PageSection title="The rules we work to" card><FactList facts={RULES} /></PageSection>
			<PageSection title="Found a security problem?" card>
				<p>Tell us privately first, so we can fix it. Only the site's admins read it.</p>
				<div>
					<Button
						icon="report"
						align="start"
						onclick={() => reportDialog.show({ kind: 'security' })}
						>Report a security problem</Button
					>
				</div>
			</PageSection>
		{/snippet}
	</Panel>
	<PageDate>Last checked {checked}</PageDate>
</Page>

<style>
	p {
		margin: 0;
	}
</style>
