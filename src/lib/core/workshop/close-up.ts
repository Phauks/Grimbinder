/**
 * What a Workshop item's picture shows (Trevor, 2026-12-31, picked "A: Close-up"): one moment of
 * the item in use, drawn by the app from the item itself, so every maker's items have one and
 * none is kept or grows old. This picks the moment and leaves out the rest of the file, which can
 * be megabytes; `features/workshop/close-ups/` draws it. A kind with nothing to see in use
 * (a rule, a connector) has none and keeps its icon.
 */
import { artFor, readArtPack } from '#lib/core/art/art-pack.ts';
import { teamTone } from '#lib/core/data/character-type.ts';
import { imageColourFor } from '#lib/core/data/image-colour.ts';
import { readInfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { NO_GAME_DATA } from '#lib/core/data/game-data.ts';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { startingAlignment, typeRole } from '#lib/core/data/ruleset/ports.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { loadScript } from '#lib/core/data/script.ts';
import type { Character } from '#lib/core/data/types.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { gameDataOf } from '#lib/core/modes/game-file-data.ts';
import { gameFileRuleset } from '#lib/core/modes/games.ts';
import { readAnyGameFile } from '#lib/core/modes/kept-files.ts';
import { readSoundPack, type PackSound } from '#lib/core/sound/sound-pack.ts';
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import {
	CLOSE_UP_SOUNDS,
	WHOLE_FILE,
	type CloseUp,
	type CloseUpReminder,
	type CloseUpSeat
} from './close-up-kinds.ts';
import { pictureHosts } from './picture-hosts.ts';
import type { WorkshopKind } from './workshop.ts';

/** `raw`'s moment; undefined when its kind has none or the file can't be drawn. */
export function closeUpOf(kind: WorkshopKind, raw: unknown): CloseUp | undefined {
	switch (kind) {
		case 'game':
			return gameCloseUp(raw);
		case 'character':
			return board(readCharacters([raw]), MAIN_GAME);
		case 'collection':
			return isObject(raw) && Array.isArray(raw.characters)
				? board(readCharacters(raw.characters.filter(isObject)), MAIN_GAME)
				: undefined;
		case 'art-pack':
			return artCloseUp(raw);
		case 'nomination-clock': {
			if (!isObject(raw)) return undefined;
			// Its sounds are most of it, and a picture makes none.
			const file = Object.fromEntries(Object.entries(raw).filter(([part]) => part !== 'sounds'));
			return { show: 'clock', file };
		}
		case 'sound-pack': {
			const sounds = closeUpSounds(raw).map(({ name, moment, music, loop }) => ({
				name,
				...(moment ? { moment } : {}),
				...(music ? { music } : {}),
				...(loop ? { loop } : {})
			}));
			return sounds.length ? { show: 'sounds', sounds } : undefined;
		}
		case 'data-pack':
			return dataCloseUp(raw);
		case 'info-tokens': {
			const read = readInfoTokenSet(raw);
			const text = read.ok ? read.set.cards.find((card) => card.text)?.text : undefined;
			return text ? { show: 'card', text } : undefined;
		}
		default: {
			const whole = WHOLE_FILE.find((k) => k === kind);
			return whole && { show: whole, file: raw };
		}
	}
}

/** The recordings a pack's picture shows: its first few. */
export function closeUpSounds(raw: unknown): PackSound[] {
	const read = readSoundPack(raw);
	return read.ok ? read.pack.sounds.slice(0, CLOSE_UP_SOUNDS) : [];
}

function gameCloseUp(raw: unknown): CloseUp | undefined {
	const read = readAnyGameFile(raw);
	if (!read.ok) return undefined;
	const { game } = read;
	if (tableKindOf(game.game) !== undefined)
		return pictureHosts(game).length ? undefined : { show: 'table', file: game };
	const file = game as Parameters<typeof gameDataOf>[0];
	const { characters } = gameDataOf(file);
	// Those of its first script are the ones a table meets first.
	const script = file.scripts?.[0]?.characters.map(String);
	const met = script ? characters.filter((c) => script.includes(c.id)) : [];
	return board(met.length >= 3 ? met : characters, gameFileRuleset(file));
}

function readCharacters(list: readonly unknown[]): readonly Character[] {
	const { script } = loadScript([{ id: '_meta', name: 'Close-up' }, ...list], NO_GAME_DATA);
	return script?.characters ?? [];
}

/**
 * A picture the app has, or one held in the file. A link to another site is left out: it would
 * tell that site about everyone who only looks at a list (security review W2, `picture-hosts.ts`).
 */
const held = (src: string) => src.startsWith(`${ICONS_PATH}/`) || src.startsWith('data:image/');

/** Everyone who takes a seat and has a picture of their own, with the side they start on. */
function seated(characters: readonly Character[], ruleset: Ruleset) {
	return characters.flatMap((character) => {
		const src = [character.image].flat()[0];
		if (!src || !held(src) || typeRole(ruleset, character.type) !== 'dealt') return [];
		return [{ character, src, team: startingAlignment(ruleset, character.type) }];
	});
}
type Seated = ReturnType<typeof seated>[number];

function pictureOf({ character: { imageColour }, src, team }: Seated, ruleset: Ruleset) {
	const colour = imageColour && imageColourFor(imageColour, team, teamTone(team, ruleset));
	return {
		src,
		...(colour ? { colour } : {}),
		...(colour && imageColour?.strength !== undefined ? { strength: imageColour.strength } : {})
	};
}

const DEAD = /\bdead\b/i;

/**
 * A night on the board: a player the other side has just marked, who someone good has a reminder
 * on too, the one who marked them, and whose reminder that is. Reminders sit on a good player,
 * where any game's make sense: some may only go on one. With one side, everyone holds their own.
 */
function board(characters: readonly Character[], ruleset: Ruleset): CloseUp | undefined {
	const all = seated(characters, ruleset);
	if (!all.length) return undefined;
	const seat = (at: Seated, reminders: CloseUpReminder[] = []): CloseUpSeat => ({
		name: at.character.name,
		picture: pictureOf(at, ruleset),
		reminders
	});
	const reminder = (from: Seated, label: string): CloseUpReminder => {
		const side = teamTone(from.team, ruleset);
		return { label, picture: pictureOf(from, ruleset), ...(side ? { side } : {}) };
	};
	const own = ({ character }: Seated) => character.reminders[0];

	const [first, ...others] = ruleset.alignments.map((a) => a.id);
	const good = all.filter((s) => s.team === first);
	const foe = others.includes('evil')
		? 'evil'
		: others.find((id) => all.some((s) => s.team === id));
	// The last type of a side is the one the rest protect.
	const type = ruleset.types.findLast(
		(t) => foe !== undefined && all.some((s) => s.team === foe && s.character.type === t.id)
	)?.id;
	const attacker = all.find((s) => s.team === foe && s.character.type === type);
	if (!attacker || !good.length) {
		const seats = all.slice(0, 3).map((s) => {
			const label = own(s);
			return seat(s, label ? [reminder(s, label)] : []);
		});
		return { show: 'board', seats };
	}
	const victim = good.find((s) => !own(s)) ?? good[0];
	const rest = good.filter((s) => s !== victim);
	const helper =
		rest.find((s) => own(s) && s.character.otherNight) ?? rest.find((s) => own(s)) ?? rest[0];
	const mark = attacker.character.reminders.find((label) => DEAD.test(label)) ?? own(attacker);
	const help = helper && own(helper);
	return {
		show: 'board',
		seats: [
			seat(victim, [
				...(mark ? [reminder(attacker, mark)] : []),
				...(helper && help ? [reminder(helper, help)] : [])
			]),
			seat(attacker),
			...(helper ? [seat(helper)] : [])
		]
	};
}

function artCloseUp(raw: unknown): CloseUp | undefined {
	const read = readArtPack(raw);
	if (!read.ok) return undefined;
	const seats = Object.keys(read.pack.pictures)
		.slice(0, 3)
		.flatMap((id): CloseUpSeat[] => {
			const src = artFor(read.pack, id, undefined);
			return src && held(src) ? [{ picture: { src }, reminders: [] }] : [];
		});
	return seats.length ? { show: 'board', seats } : undefined;
}

function dataCloseUp(raw: unknown): CloseUp | undefined {
	const read = readDataPack(raw);
	if (!read.ok) return undefined;
	const list = read.pack.words?.[0];
	if (list) return { show: 'words', list: list.name, word: list.words[0] };
	const asked = read.pack.questions?.[0]?.questions[0];
	return asked && { show: 'question', question: asked.question, answer: asked.answer };
}

/** How loud each of `WAVE_BARS` even parts of `samples` is, the loudest at 100. */
export function waveOf(loudness: readonly number[]): number[] {
	const loudest = Math.max(...loudness, 0);
	return loudness.map((level) => (loudest ? Math.round((level / loudest) * 100) : 0));
}
