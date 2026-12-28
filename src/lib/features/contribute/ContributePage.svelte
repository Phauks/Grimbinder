<script lang="ts">
	import { resolve } from '$app/paths';
	import { REPOSITORY_URL } from '#lib/core/brand.ts';
	import { SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import ApplyDialog from './ApplyDialog.svelte';
	import RoleDetail from './RoleDetail.svelte';
	import { ROLE_ICONS, ROLES, roleLine, roleName, type Role } from './roles.ts';

	// Trevor, 2026-12-28, picked "B: list with role details": the chosen role beside the list, or in
	// a sheet where there is room for the list alone.

	/** The content's width, in rem, from which the list and the role fit side by side. */
	const WIDE_REM = 44;
	const font = watchRootFont();
	let width = $state(0);
	const wide = $derived(width >= WIDE_REM * font.current);

	let chosen = $state<Role>('moderator');
	let sheet = $state(false);
	let applying = $state(false);

	function choose(role: Role) {
		chosen = role;
		if (!wide) sheet = true;
	}

	async function apply() {
		if (!(await ensureSignedIn(t('contribute.signIn')))) return;
		sheet = false;
		applying = true;
	}

	/** What anyone can do now, without applying: each a page, a site or a window. */
	const now: {
		icon: IconSlot;
		name: string;
		line: string;
		href?: string;
		onclick?: () => void;
	}[] = $derived([
		{
			icon: 'buildScript',
			name: t('contribute.games'),
			line: t('contribute.games.line'),
			href: resolve('/game-designer')
		},
		{
			icon: 'background',
			name: t('contribute.art'),
			line: t('contribute.art.line'),
			href: resolve('/library')
		},
		{
			icon: 'language',
			name: t('contribute.translate'),
			line: t('contribute.translate.line'),
			href: resolve('/library/languages')
		},
		{
			icon: 'faq',
			name: t('contribute.rulings'),
			line: t('contribute.rulings.line'),
			href: resolve('/rulings')
		},
		{
			icon: 'api',
			name: t('contribute.code'),
			line: t('contribute.code.line'),
			href: REPOSITORY_URL
		},
		{
			icon: 'report',
			name: t('contribute.problem'),
			line: t('contribute.problem.line'),
			onclick: () => reportDialog.show()
		},
		...(SUPPORT_OPEN
			? [
					{
						icon: 'sponsor' as const,
						name: t('support.title'),
						line: t('contribute.support.line'),
						href: resolve('/support-us')
					}
				]
			: [])
	]);
</script>

<Page>
	<div class="contribute" class:wide bind:clientWidth={width}>
		<div class="lists">
			<PageSection title={t('contribute.team')}>
				<ul data-testid="contribute-roles">
					{#each ROLES as role (role)}
						<ItemRow
							icon={ROLE_ICONS[role]}
							name={roleName(role)}
							line={roleLine(role)}
							wrap
							current={wide && chosen === role}
							onclick={() => choose(role)}
						>
							{#snippet state()}<Icon name="forward" />{/snippet}
						</ItemRow>
					{/each}
				</ul>
			</PageSection>
			<PageSection title={t('contribute.now')}>
				<ul data-testid="contribute-now">
					{#each now as way (way.name)}
						<ItemRow {...way} wrap>
							{#snippet state()}<Icon name="forward" />{/snippet}
						</ItemRow>
					{/each}
				</ul>
			</PageSection>
		</div>
		{#if wide}<RoleDetail role={chosen} onApply={() => void apply()} />{/if}
	</div>
</Page>

<BottomSheet bind:open={() => sheet && !wide, (open) => (sheet = open)} title={roleName(chosen)}>
	<RoleDetail role={chosen} titled={false} onApply={() => void apply()} />
</BottomSheet>
<ApplyDialog bind:open={applying} start={chosen} />

<style>
	.contribute {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
		max-width: 68rem;
		padding-block: var(--space-3);
	}
	.contribute.wide {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.lists {
		display: grid;
		gap: var(--space-5);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
