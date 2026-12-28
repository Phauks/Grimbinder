<script lang="ts">
	import {
		MODERATOR_AGREE_API,
		MODERATOR_RULES_AT
	} from '#lib/core/protocol/admin/moderator-protocol.ts';
	import { post } from '#lib/features/admin/act-api.ts';
	import AcceptRulesSheet from '#lib/features/join-rules/AcceptRulesSheet.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { account } from './account.svelte.ts';
	import { ensureAdult } from './adult-check.svelte.ts';

	/**
	 * What a new admin or moderator does before they read what people reported: says they are 18 or
	 * over and agrees to the rules. The server lets them see nothing before (worker/admins.ts).
	 */
	const moderator = $derived(account.moderator !== undefined);
	let open = $state(false);
	let busy = $state(false);

	async function read() {
		if (await ensureAdult('moderator')) open = true;
	}

	async function agree() {
		busy = true;
		try {
			const response = await post(MODERATOR_AGREE_API, {});
			if (!response.ok) throw new Error(await response.text());
			open = false;
			await account.refresh();
		} catch {
			toast(t('moderator.failed'), t('reports.sendFailedDetail'));
		} finally {
			busy = false;
		}
	}
</script>

<p>{t('moderator.first')}</p>
<Button onclick={() => void read()}>{t('moderator.read')}</Button>

<AcceptRulesSheet
	bind:open
	name={t(moderator ? 'team.role.moderator' : 'team.role.admin')}
	rules={{
		text: t(moderator ? 'moderator.rules.text' : 'admin.rules.text'),
		at: MODERATOR_RULES_AT
	}}
	{busy}
	acceptLabel={t('moderator.agree')}
	onAccept={() => void agree()}
/>

<style>
	p {
		margin: 0;
	}
</style>
