/**
 * Lint: a box that scrolls up and down says when there is more above or below (Trevor,
 * 2026-12-23: "visual cues when something is above or below and you can't see it"), with the
 * glowing line of `{@attach moreGlow}` (src/lib/ui/more-glow.ts). A component whose styles make
 * a box scroll up and down and that never attaches it fails.
 *
 * MORE_GLOW_TODO lists the components still to get it; it only shrinks. NO_GLOW lists the boxes that go without, each with why.
 *
 * Scans src. Run by `npm run lint`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Boxes that never glow. */
export const NO_GLOW: Readonly<Record<string, string>> = {
	'src/lib/ui/primitives/RichTextField.svelte': 'A field being typed in, which follows the caret.',
	'src/lib/features/about/LaunchScreen.svelte':
		'A logo and a progress bar over the app for a few seconds, with nothing to read down.',
	'src/lib/features/voice/CaptionsStrip.svelte': 'Captions, which follow what is being said.',
	'src/lib/features/room-map/RoomMapEditor.svelte': 'A map that is moved about, not read down.',
	'src/lib/features/test-room/TestRoomPage.svelte': 'A wall of phones that also scrolls sideways.'
};

/** Still to get it; only shrinks. */
export const MORE_GLOW_TODO: readonly string[] = [
	// Being rebuilt with every other table.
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
