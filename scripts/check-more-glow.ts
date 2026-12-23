/**
 * Lint: a box that scrolls up and down says when there is more above or below (Trevor,
 * 2026-12-23: "visual cues when something is above or below and you can't see it"), with the
 * glowing line of `{@attach moreGlow}` (src/lib/ui/more-glow.ts). A component whose styles make
 * a box scroll up and down and that never attaches it fails.
 *
 * MORE_GLOW_TODO lists the components still to get it (the game screen and the shared dialogs
 * came first); it only shrinks. NO_GLOW lists the boxes that go without, each with why.
 *
 * Scans src. Run by `npm run lint`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Boxes that never glow. */
export const NO_GLOW: Readonly<Record<string, string>> = {
	'src/lib/ui/primitives/RichTextField.svelte': 'A field being typed in, which follows the caret.',
	'src/lib/features/room-map/RoomMapEditor.svelte': 'A map that is moved about, not read down.',
	'src/lib/features/test-room/TestRoomPage.svelte': 'A wall of phones that also scrolls sideways.'
};

/** Still to get it; only shrinks. */
export const MORE_GLOW_TODO: readonly string[] = [
	'src/lib/features/about/UpdateBanner.svelte',
	'src/lib/features/admin/CopiesPanel.svelte',
	'src/lib/features/character-lab/LabPanel.svelte',
	'src/lib/features/characters/CharacterPicker.svelte',
	'src/lib/features/info-tokens/ChainBar.svelte',
	'src/lib/features/library/ItemPane.svelte',
	'src/lib/features/library/LibraryBrowser.svelte',
	'src/lib/features/messages/PickFriends.svelte',
	'src/lib/features/mode-builder/BuilderOutput.svelte',
	'src/lib/features/mode-builder/DesignerNav.svelte',
	'src/lib/features/mode-builder/ModeBuilderPage.svelte',
	'src/lib/features/modes/CampaignPage.svelte',
	'src/lib/features/modes/CampaignScripts.svelte',
	'src/lib/features/modes/ModeInspectDialog.svelte',
	'src/lib/features/reference/CharacterDataDialog.svelte',
	'src/lib/features/reference/ReferencePage.svelte',
	'src/lib/features/reports/ReportDialog.svelte',
	'src/lib/features/reports/ReportsInbox.svelte',
	'src/lib/features/script-builder/ScriptBuilderPage.svelte',
	'src/lib/features/scripts/ImportBox.svelte',
	'src/lib/features/scripts/ScriptPicker.svelte',
	'src/lib/features/setup/RevealDialog.svelte',
	'src/lib/features/shell/AppNav.svelte',
	'src/lib/features/show/ShownCard.svelte',
	'src/lib/features/showcase/ShowcasePage.svelte',
	'src/lib/features/voice/CallBeside.svelte',
	'src/lib/features/voice/CaptionsStrip.svelte',
	'src/lib/features/voice/chat/ChatComposer.svelte',
	'src/lib/features/voice/chat/ChatConduct.svelte',
	'src/lib/features/voice/chat/ChatList.svelte',
	'src/lib/features/voice/chat/ChatThread.svelte',
	'src/lib/features/voice/talks/TalkStage.svelte',
	'src/lib/features/workshop/file-guide/KindGuidePage.svelte',
	'src/lib/ui/builder/JsonDialog.svelte',
	'src/lib/ui/layout/ContentsLayout.svelte',
	'src/lib/ui/layout/Page.svelte',
	'src/lib/ui/layout/PageSection.svelte',
	'src/lib/ui/table/DataTable.svelte'
];

const SCROLLS = /overflow(?:-y)?:\s*(?:[a-z]+\s+)?(?:auto|scroll)\s*[;}]/;

/** Whether a component has a box that scrolls up and down and no glowing line. */
export function lacksGlow(source: string): boolean {
	const styles = source.slice(source.indexOf('<style')).replace(/\/\*[\s\S]*?\*\//g, '');
	return (
		source.includes('<style') && SCROLLS.test(styles) && !source.includes('{@attach moreGlow}')
	);
}

function* components(dir: string): Generator<string> {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) yield* components(path);
		else if (entry.name.endsWith('.svelte')) yield path;
	}
}

if (process.argv.includes('--run')) {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const lacking = [...components(join(root, 'src'))]
		.filter((path) => lacksGlow(readFileSync(path, 'utf8')))
		.map((path) => relative(root, path).split(sep).join('/'));
	const missing = lacking.filter((file) => !(file in NO_GLOW) && !MORE_GLOW_TODO.includes(file));
	const done = MORE_GLOW_TODO.filter((file) => !lacking.includes(file));
	for (const file of missing) {
		console.error(
			`${file}: a box scrolls up and down with no {@attach moreGlow} (ui/more-glow.ts)`
		);
	}
	for (const file of done) {
		console.error(`${file}: has its glowing line, or is gone; take it off MORE_GLOW_TODO`);
	}
	if (missing.length > 0 || done.length > 0) process.exit(1);
}
