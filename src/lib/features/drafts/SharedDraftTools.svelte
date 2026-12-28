<script lang="ts">
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import type { DraftFile } from '#lib/core/drafts/draft-protocol.ts';
	import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { modeJson } from '#lib/features/library/mode-items.ts';
	import { shownAbout } from '#lib/features/modes/shown-about.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import ItemLinkDialog from '#lib/features/workshop/ItemLinkDialog.svelte';
	import ItemPeople from '#lib/features/workshop/ItemPeople.svelte';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import ShareDialog from '#lib/features/workshop/ShareDialog.svelte';
	import { fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { sharedDraft } from './shared-draft.svelte.ts';

	/**
	 * The title row of a draft edited with others: its people, and Publish in the place of Save.
	 */
	interface Props {
		item: string;
		/** The file as the app plays it, once it has no problems. */
		built?: GameMode | SpecialRule | AnyGameFile;
		name: string;
		tests?: unknown;
		/** Its people have a button here too, where the row has room for it. */
		showsPeople: boolean;
	}
	let { item, built, name, tests, showsPeople }: Props = $props();

	let page = $state.raw<WorkshopPage>();
	let people = $state(false);
	let showLink = $state(false);
	/** What is being published: the draft as it was when they chose Publish. */
	let sent = $state.raw<{
		file: GameMode | SpecialRule | AnyGameFile;
		tests?: unknown;
		languages?: DraftFile['languages'];
		seq: number;
		over: number;
	}>();
	let publishing = $state(false);

	function publish() {
		if (!built) return;
		const { seq, from, draft } = sharedDraft;
		sent = { file: built, tests, languages: draft?.languages, seq, over: from };
		publishing = true;
	}

	export async function showPeople() {
		try {
			page = await fetchItemPage(item);
			people = page !== undefined;
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		}
	}
	export function report() {
		reportDialog.show({
			kind: 'workshop',
			title: `${name}: `,
			about: { kind: 'item', id: item, draft: true }
		});
	}
</script>

{#if showsPeople}
	<IconButton
		icon="follow"
		label={t('together.addPeople')}
		short={t('workshop.share.people')}
		onclick={showPeople}
	/>
{/if}
<IconButton
	icon="publish"
	label={t('workshop.publish.button')}
	short={t('workshop.publish.confirm')}
	disabled={!built || !sharedDraft.online || sharedDraft.reads}
	onclick={publish}
/>

{#if page && people}
	{#if managesItem(page.role)}
		<ShareDialog
			bind:open={people}
			{page}
			onChanged={(changed) => (page = changed)}
			onQrCode={() => (showLink = true)}
		/>
	{:else}
		<ItemPeople bind:open={people} {page} onLeft={() => (people = false)} />
	{/if}
{/if}
<ItemLinkDialog bind:open={showLink} id={item} {name} />
{#if publishing && sent}
	{@const { file, seq, over, languages } = sent}
	<PublishDialog
		bind:open={publishing}
		kind={file.kind ?? 'game-mode'}
		from={item}
		draft={{
			over,
			languages,
			onPublished: (version) => sharedDraft.publishedAs(version, seq)
		}}
		file={modeJson(file)}
		name={file.name}
		about={file.kind === 'game' ? file.about : shownAbout(file)}
		game={file.kind === 'game' ? undefined : (file.games[0]?.id ?? MAIN_GAME.id)}
		tests={sent.tests}
	/>
{/if}
