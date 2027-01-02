/**
 * The commands of Tabletop Simulator's guide (https://api.tabletopsimulator.com/) that have no
 * counterpart here. What runs a script answers them with nothing and lists them; what reads one
 * marks them. Apart from the commands themselves, which bring the Lua that runs them along.
 */

/** An object's commands and values. */
export const THING_MISSING: ReadonlySet<string> = new Set([
	...['setState', 'shuffleStates', 'setInvisibleTo', 'setHiddenFrom'],
	...['attachHider', 'attachInvisibleHider', 'cut', 'split', 'spread', 'reset', 'search'],
	...['dealToColorWithOffset', 'getSelectingPlayers', 'addToPlayerSelection', 'getComponent'],
	...['removeFromPlayerSelection', 'attachTo'],
	...['getComponents', 'getChildren', 'getChild', 'removeAttachments', 'destroyAttachment'],
	...['getComponentInChildren', 'getComponentsInChildren', 'getVars'],
	...['destroyAttachments', 'getFogOfWarReveal', 'setFogOfWarReveal', 'setAt', 'getBook'],
	...['AssetBundle', 'Book', 'Browser', 'RPGFigurine', 'LayoutZone']
]);

/** Whole parts of that game: what is asked of them does nothing, but for a few answers. */
export const GROUPS_MISSING: readonly string[] = [
	...['UI', 'Lighting', 'Grid', 'Backgrounds', 'Tables', 'MusicPlayer', 'Notes', 'Time'],
	...['Info', 'Hands', 'Turns', 'Physics']
];

export const GLOBALS_MISSING: readonly string[] = [
	...['spawnObjectJSON', 'spawnObjectData', 'copy', 'paste', 'group', 'clearPixelPaint'],
	...['clearVectorPaint', 'getNotebookTabs', 'setNotebookTab', 'editNotebookTab'],
	...['addNotebookTab', 'sendExternalMessage'],
	...['removeNotebookTab', 'setLookingForPlayers', 'getLookingForPlayers', 'getPlayerHand']
];

export const PERSON_MISSING: readonly string[] = [
	...['changeColor', 'copy', 'paste', 'kick', 'setHandTransform', 'showConfirmDialog']
];

/** Commands that answer as if they had worked, so a script goes on, and change nothing. */
export const QUIET = {
	global: [
		...['setNotes', 'addHotkey', 'addContextMenuItem', 'clearContextMenu', 'flipTable']
	] as readonly string[],
	person: [
		...['lookAt', 'pingTable', 'setCameraMode', 'attachCameraToObject', 'clearSelectedObjects'],
		...['promote', 'mute', 'blind', 'setUITheme', 'showInfoDialog']
	] as readonly string[],
	/** A script here never reaches the internet, so each of these is a request that failed. */
	web: ['get', 'post', 'put', 'delete', 'head', 'custom'] as readonly string[]
};

/** What the missing groups answer all the same. */
const ANSWERED = new Set([
	...['Hands.getHands', 'Turns.getNextTurnColor', 'Turns.getPreviousTurnColor'],
	'Physics.getGravity'
]);
const ON_A_THING = new Set([...THING_MISSING, ...PERSON_MISSING, ...QUIET.person]);
const ON_ITS_OWN = new Set([...GLOBALS_MISSING, ...QUIET.global]);

/**
 * Whether a command in a script does nothing here: written by itself (`flipTable`), with its
 * group (`MusicPlayer.play`), or asked of an object or a player, which read the same.
 */
export function doesNothing(command: string, of: 'thing' | 'group' | 'none'): boolean {
	// A vector has a `setAt` too, which works, and is where makers use it.
	if (of === 'thing') return ON_A_THING.has(command) && command !== 'setAt';
	if (of === 'none') return ON_ITS_OWN.has(command);
	const group = command.slice(0, command.indexOf('.'));
	return group === 'WebRequest' || (GROUPS_MISSING.includes(group) && !ANSWERED.has(command));
}
