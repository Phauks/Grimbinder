<script lang="ts">
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { payments } from '#lib/features/plans/payments-client.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { supportStatus } from './support-status.svelte.ts';

	/**
	 * Whether their profile picture shows on the Credits page (Trevor, 2026-12-28): off until they
	 * turn it on, for a Supporter or a Pro member who is 18 or over.
	 */
	const status = $derived(supportStatus.current);
	let busy = $state(false);

	async function save(on: boolean): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			if (on && !(await ensureAdult('credits-picture'))) return;
			supportStatus.current = await payments.setCreditsPicture(on);
		} catch (e) {
			toast(t('support.picture.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<SettingToggle
	label={t('support.picture')}
	description={t('support.picture.who')}
	testid="credits-picture"
	checked={status?.picture ?? false}
	disabled={busy || !status || !(status.mayPicture || status.picture)}
	onChange={save}
/>
