/** How to write a file of every kind the Workshop takes, one guide per kind (`guide.ts`). */
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { CHARACTER_GUIDE, COLLECTION_GUIDE, SCRIPT_GUIDE } from './characters.ts';
import { NOMINATION_CLOCK_GUIDE } from './clocks.ts';
import { GAME_GUIDE, GAME_MODE_GUIDE, SPECIAL_RULE_GUIDE } from './games.ts';
import { DICE_SET_GUIDE } from './dice-sets.ts';
import { CONVERTER_GUIDE } from './converters.ts';
import { DATA_PACK_GUIDE } from './data-packs.ts';
import type { FileGuide } from './guide.ts';
import {
	ART_PACK_GUIDE,
	BACKGROUND_GUIDE,
	LAUREL_GUIDE,
	LAUREL_MOTION_GUIDE,
	THEME_GUIDE
} from './looks.ts';
import { SOUND_PACK_GUIDE } from './sounds.ts';
import { ACHIEVEMENTS_GUIDE, BUNDLE_GUIDE, CONNECTOR_GUIDE, INFO_TOKENS_GUIDE } from './table.ts';

export type { FileGuide, GuideField, GuideLimit, GuideObject } from './guide.ts';

/** A kind added to `SHARED_KINDS` fails the type check here until its guide is written. */
export const FILE_GUIDES: Readonly<Record<SharedKind, FileGuide>> = {
	game: GAME_GUIDE,
	'game-mode': GAME_MODE_GUIDE,
	'special-rule': SPECIAL_RULE_GUIDE,
	script: SCRIPT_GUIDE,
	character: CHARACTER_GUIDE,
	collection: COLLECTION_GUIDE,
	bundle: BUNDLE_GUIDE,
	'art-pack': ART_PACK_GUIDE,
	background: BACKGROUND_GUIDE,
	'sound-pack': SOUND_PACK_GUIDE,
	'data-pack': DATA_PACK_GUIDE,
	achievements: ACHIEVEMENTS_GUIDE,
	laurel: LAUREL_GUIDE,
	'laurel-motion': LAUREL_MOTION_GUIDE,
	'info-tokens': INFO_TOKENS_GUIDE,
	theme: THEME_GUIDE,
	'nomination-clock': NOMINATION_CLOCK_GUIDE,
	'dice-set': DICE_SET_GUIDE,
	connector: CONNECTOR_GUIDE,
	converter: CONVERTER_GUIDE
};
