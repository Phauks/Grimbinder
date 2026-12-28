<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** What an account is, beside its name: Admin or Moderator, and Pro (Trevor, 2026-12-23: "Also show as status (Pro)"). */
	let {
		admin,
		moderator = false,
		pro
	}: { admin: boolean; moderator?: boolean; pro: boolean } = $props();
</script>

{#if admin || moderator}<small>{t(admin ? 'account.switch.admin' : 'team.role.moderator')}</small
	>{/if}
{#if pro}<small class="pro">{t('plans.pro')}</small>{/if}

<style>
	small {
		flex: none;
		color: var(--on-surface-muted);
		font-size: 0.75rem;
	}
	.pro {
		padding: 0 var(--space-2);
		border: 1px solid currentcolor;
		border-radius: 999rem; /* px-ok: a pill's ends are round at any size */
		color: var(--heading);
	}
</style>
