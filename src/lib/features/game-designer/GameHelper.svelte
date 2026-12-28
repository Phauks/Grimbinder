<script lang="ts">
	import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
	import { changesGame, gameToSend, gameWithDraft } from '#lib/core/helper/use-draft.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { sharedDraft } from '#lib/features/drafts/shared-draft.svelte.ts';
	import HelperPanel from '#lib/features/helper/HelperPanel.svelte';
	import { gameTalk } from '#lib/features/helper/helper-talk.svelte.ts';
	import { modeDraft, type ModeDraft } from './draft.svelte.ts';
	import {
		dayCounted,
		dayLine,
		dealLine,
		deathLine,
		nightLine,
		nightNarrated,
		winLines
	} from './flow-lines.ts';

	/** The Helper on the Game designer, writing whole games. */
	interface Props {
		/** After a draft goes in the form (closes the sheet it is in). */
		onUsed?: () => void;
	}
	let { onUsed }: Props = $props();

	const now = $derived(modeDraft.current);

	function lines(file: Record<string, unknown>) {
		const parts = partsAsPlayed((file.game ?? {}) as Record<string, unknown>, undefined);
		const runs = [dealLine(parts)];
		const byHand: string[] = [];
		(nightNarrated(parts) ? runs : byHand).push(nightLine(parts));
		(dayCounted(parts) ? runs : byHand).push(dayLine(parts));
		const death = deathLine(parts);
		if (death) runs.push(`${t('modes.designer.death')}: ${death}`);
		runs.push(...winLines(parts).map(({ name, line }) => t('helper.wins', { name, line })));
		const line = (text: string) => ({ text });
		return { runs: runs.map(line), byHand: byHand.map(line) };
	}

	/** Its tests and the copy it is saved as stay with a game the draft changes, never with another. */
	function use(file: Record<string, unknown>): ModeDraft {
		const { editing, tests } = now;
		const same = changesGame(now.file, file);
		modeDraft.replace({
			file: gameWithDraft(now.file, file),
			...(same && editing ? { editing } : {}),
			...(same && tests !== undefined ? { tests } : {})
		});
		onUsed?.();
		return modeDraft.current;
	}
</script>

<HelperPanel
	talk={gameTalk}
	form={now}
	sending={gameToSend(now.file)}
	{lines}
	onUse={use}
	onUndo={(before) => modeDraft.replace(before)}
	note={sharedDraft.item && t('together.helper')}
>
	{#snippet row(file)}
		<div>
			<strong>{file.name}</strong>
			<p>{file.about ?? ''}</p>
		</div>
	{/snippet}
</HelperPanel>

<style>
	p {
		margin: 0;
	}
</style>
