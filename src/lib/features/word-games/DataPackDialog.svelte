<script lang="ts">
	import {
		badQuestionLine,
		draftOf,
		packOf,
		type PackDraft
	} from '#lib/core/word-games/data-pack-edit.ts';
	import {
		MAX_DATA_PACK_NAME,
		MAX_GROUP_NAME,
		readDataPack,
		type DataPack
	} from '#lib/core/word-games/data-pack.ts';
	import { madeOwn } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import { untrack } from 'svelte';
	import { dataPacks } from './data-packs.svelte.ts';

	/**
	 * Makes or changes a data pack: its name, then a box for each word list and each kind of
	 * question. Nothing changes until Confirm. Mount it only while open.
	 */
	interface Props {
		open?: boolean;
		/** The pack to change; a new one when left out. */
		pack?: DataPack;
		onsaved?: (id: string) => void;
	}

	let { open = $bindable(false), pack, onsaved }: Props = $props();
	let draft = $state<PackDraft>(
		untrack(() => {
			const from = draftOf(pack);
			// A new pack starts with one word list to type in.
			return pack ? from : { ...from, words: [{ name: '', text: '' }] };
		})
	);
	let problem = $state('');

	function save() {
		const bad = draft.questions.map((group) => badQuestionLine(group.text)).find((at) => at);
		if (bad) {
			problem = t('word-games.packBadLine', { line: bad });
			return;
		}
		const read = readDataPack(packOf(draft, pack, `pack-${Date.now().toString(36)}`));
		if (!read.ok) {
			problem = t(
				read.problem === 'no-name' ? 'word-games.packNoName' : 'word-games.packUnfinished'
			);
			return;
		}
		dataPacks.add(read.pack);
		madeOwn('data-pack', read.pack.id, `data:${read.pack.id}`);
		open = false;
		onsaved?.(read.pack.id);
	}

	const sections = [
		{
			key: 'words',
			title: 'word-games.packWords',
			text: 'word-games.packWordsBox',
			add: 'word-games.packAddList'
		},
		{
			key: 'questions',
			title: 'word-games.packQuestions',
			text: 'word-games.packQuestionsBox',
			add: 'word-games.packAddKind'
		}
	] as const;
</script>

<Dialog bind:open title={pack ? pack.name : t('word-games.newPack')}>
	<div class="pack" data-testid="data-pack-editor">
		<TextField
			label={t('word-games.packName')}
			bind:value={draft.name}
			maxlength={MAX_DATA_PACK_NAME}
		/>
		{#each sections as section (section.key)}
			<section>
				<SettingHeading title={t(section.title)} />
				{#each draft[section.key] as group, i (i)}
					<TextField
						label={t('word-games.packListName')}
						bind:value={group.name}
						maxlength={MAX_GROUP_NAME}
					/>
					<TextField label={t(section.text)} bind:value={group.text} multiline rows={6} />
				{/each}
				<Button icon="add" onclick={() => draft[section.key].push({ name: '', text: '' })}>
					{t(section.add)}
				</Button>
			</section>
		{/each}
	</div>
	<!-- Always here, so the buttons don't move when something is wrong. -->
	<p class="problem" aria-live="polite">{problem || '\u00a0'}</p>
	<ModalActions onCancel={() => (open = false)} onConfirm={save} />
</Dialog>

<style>
	.pack,
	section {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 2);
	}

	.problem {
		margin: 0;
		color: var(--danger);
	}
</style>
