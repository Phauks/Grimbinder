import type { Catalog } from '#lib/i18n/catalog.ts';
import { account } from '#lib/i18n/messages/en/account.ts';
import { fonts } from '#lib/i18n/messages/en/fonts.ts';
import { codes } from '#lib/i18n/messages/en/codes.ts';
import { surveys } from '#lib/i18n/messages/en/surveys.ts';
import { common } from '#lib/i18n/messages/en/common.ts';
import { picker } from '#lib/i18n/messages/en/picker.ts';
import { setup } from '#lib/i18n/messages/en/setup.ts';
import { bluffs } from '#lib/i18n/messages/en/bluffs.ts';
import { infoTokens } from '#lib/i18n/messages/en/info-tokens.ts';
import { show } from '#lib/i18n/messages/en/show.ts';
import { errors } from '#lib/i18n/messages/en/errors.ts';
import { reports } from '#lib/i18n/messages/en/reports.ts';
import { player } from '#lib/i18n/messages/en/player.ts';
import { room } from '#lib/i18n/messages/en/room.ts';
import { share } from '#lib/i18n/messages/en/share.ts';
import { day } from '#lib/i18n/messages/en/day.ts';
import { slow } from '#lib/i18n/messages/en/slow.ts';
import { coStorytellers } from '#lib/i18n/messages/en/co-storytellers.ts';
import { scripts } from '#lib/i18n/messages/en/scripts.ts';
import { characters } from '#lib/i18n/messages/en/characters.ts';
import { glossary } from '#lib/i18n/messages/en/glossary.ts';
import { reference } from '#lib/i18n/messages/en/reference.ts';
import { shell } from '#lib/i18n/messages/en/shell.ts';
import { settings } from '#lib/i18n/messages/en/settings.ts';
import { scratch } from '#lib/i18n/messages/en/scratch.ts';
import { library } from '#lib/i18n/messages/en/library.ts';
import { history } from '#lib/i18n/messages/en/history.ts';
import { scriptBuilder } from '#lib/i18n/messages/en/script-builder.ts';
import { characterBuilder } from '#lib/i18n/messages/en/character-builder.ts';
import { modes } from '#lib/i18n/messages/en/modes.ts';
import { maintenance } from '#lib/i18n/messages/en/maintenance.ts';
import { savant } from '#lib/i18n/messages/en/savant.ts';
import { friends } from '#lib/i18n/messages/en/friends.ts';
import { groups } from '#lib/i18n/messages/en/groups.ts';
import { guesses } from '#lib/i18n/messages/en/guesses.ts';
import { joinRules } from '#lib/i18n/messages/en/join-rules.ts';
import { latePlayer } from '#lib/i18n/messages/en/late-player.ts';
import { playerStats } from '#lib/i18n/messages/en/player-stats.ts';
import { storytellers } from '#lib/i18n/messages/en/storytellers.ts';
import { lab } from '#lib/i18n/messages/en/lab.ts';
import { helper } from '#lib/i18n/messages/en/helper.ts';
import { plans } from '#lib/i18n/messages/en/plans.ts';
import { support } from '#lib/i18n/messages/en/support.ts';
import { about } from '#lib/i18n/messages/en/about.ts';
import { faq } from '#lib/i18n/messages/en/faq.ts';
import { tour } from '#lib/i18n/messages/en/tour.ts';
import { showcase } from '#lib/i18n/messages/en/showcase.ts';
import { developers } from '#lib/i18n/messages/en/developers.ts';
import { downloads } from '#lib/i18n/messages/en/downloads.ts';
import { publicGames } from '#lib/i18n/messages/en/public-games.ts';
import { schedule } from '#lib/i18n/messages/en/schedule.ts';
import { trickDesigner } from '#lib/i18n/messages/en/trick-designer.ts';
import { trickGames } from '#lib/i18n/messages/en/trick-games.ts';
import { wordGames } from '#lib/i18n/messages/en/word-games.ts';
import { oneNight } from '#lib/i18n/messages/en/one-night.ts';
import { secretChoice } from '#lib/i18n/messages/en/secret-choice.ts';
import { nominationVote } from '#lib/i18n/messages/en/nomination-vote.ts';
import { events } from '#lib/i18n/messages/en/events.ts';
import { news } from '#lib/i18n/messages/en/news.ts';
import { none } from '#lib/i18n/messages/en/none.ts';
import { electionDesigner } from '#lib/i18n/messages/en/election-designer.ts';
import { gameFlow } from '#lib/i18n/messages/en/game-flow.ts';
import { nightDesigner } from '#lib/i18n/messages/en/night-designer.ts';
import { wordDesigner } from '#lib/i18n/messages/en/word-designer.ts';
import { roundDesigner } from '#lib/i18n/messages/en/round-designer.ts';
import { roundPages } from '#lib/i18n/messages/en/round-pages.ts';
import { roomsDesigner } from '#lib/i18n/messages/en/rooms-designer.ts';
import { roundTests } from '#lib/i18n/messages/en/round-tests.ts';
import { dealDesigner } from '#lib/i18n/messages/en/deal-designer.ts';
import { together } from '#lib/i18n/messages/en/together.ts';
import { tableDesigner } from '#lib/i18n/messages/en/table-designer.ts';
import { elections } from '#lib/i18n/messages/en/elections.ts';
import { openTable } from '#lib/i18n/messages/en/open-table.ts';
import { tableMaker } from '#lib/i18n/messages/en/table-maker.ts';
import { narrator } from '#lib/i18n/messages/en/narrator.ts';
import { besideCall } from '#lib/i18n/messages/en/beside-call.ts';
import { voiceChannels } from '#lib/i18n/messages/en/voice-channels.ts';
import { voice } from '#lib/i18n/messages/en/voice.ts';
import { stream } from '#lib/i18n/messages/en/stream.ts';
import { messages } from '#lib/i18n/messages/en/messages.ts';
import { callHost } from '#lib/i18n/messages/en/call-host.ts';
import { rulebooks } from '#lib/i18n/messages/en/rulebooks.ts';
import { rulings } from '#lib/i18n/messages/en/rulings.ts';
import { extensions } from '#lib/i18n/messages/en/extensions.ts';
import { twitch } from '#lib/i18n/messages/en/twitch.ts';
import { notifications } from '#lib/i18n/messages/en/notifications.ts';
import { discord } from '#lib/i18n/messages/en/discord.ts';
import { forum } from '#lib/i18n/messages/en/forum.ts';
import { printExport } from '#lib/i18n/messages/en/print-export.ts';
import { tableExport } from '#lib/i18n/messages/en/table-export.ts';
import { tableImport } from '#lib/i18n/messages/en/table-import.ts';
import { pictures } from '#lib/i18n/messages/en/pictures.ts';
import { words } from '#lib/i18n/messages/en/words.ts';
import { workshop } from '#lib/i18n/messages/en/workshop.ts';
import { art } from '#lib/i18n/messages/en/art.ts';
import { achievements } from '#lib/i18n/messages/en/achievements.ts';
import { credits } from '#lib/i18n/messages/en/credits.ts';
import { converters } from '#lib/i18n/messages/en/converters.ts';
import { contribute } from '#lib/i18n/messages/en/contribute.ts';
import { backgroundBuilder } from '#lib/i18n/messages/en/background-builder.ts';
import { laurelBuilder } from '#lib/i18n/messages/en/laurel-builder.ts';
import { layers } from '#lib/i18n/messages/en/layers.ts';
import { nominationClock } from '#lib/i18n/messages/en/nomination-clock.ts';
import { diceSets } from '#lib/i18n/messages/en/dice-sets.ts';
import { themes } from '#lib/i18n/messages/en/themes.ts';
import { languages } from '#lib/i18n/messages/en/languages.ts';
import { laurels } from '#lib/i18n/messages/en/laurels.ts';
import { apiKeys } from '#lib/i18n/messages/en/api-keys.ts';
import { webhooks } from '#lib/i18n/messages/en/webhooks.ts';
import { twoRooms } from '#lib/i18n/messages/en/two-rooms.ts';
import { admin } from '#lib/i18n/messages/en/admin.ts';
import { table } from '#lib/i18n/messages/en/table.ts';
import { search } from '#lib/i18n/messages/en/search.ts';

/**
 * The English catalog: the source of truth for message keys and their placeholders.
 *
 * Each area keeps its English in its own file under messages/en/ (one per feature folder,
 * plus `common` for shared words), so threads moving their text don't edit the same file.
 * Keys are written out in full as `<area>.<name>` so a search for a key finds its use.
 * A message is either a string with `{name}` placeholders, or plural forms keyed by
 * `Intl.PluralRules` category with a `{count}`.
 */
export const en = {
	...shell,
	...settings,
	...codes,
	...surveys,
	...common,
	...fonts,
	...setup,
	...latePlayer,
	...playerStats,
	...picker,
	...errors,
	...reports,
	...admin,
	...room,
	...share,
	...show,
	...infoTokens,
	...bluffs,
	...day,
	...slow,
	...coStorytellers,
	...account,
	...scripts,
	...player,
	...characters,
	...glossary,
	...reference,
	...scratch,
	...library,
	...history,
	...friends,
	...groups,
	...guesses,
	...messages,
	...callHost,
	...rulebooks,
	...rulings,
	...extensions,
	...twitch,
	...notifications,
	...discord,
	...forum,
	...joinRules,
	...scriptBuilder,
	...characterBuilder,
	...modes,
	...maintenance,
	...savant,
	...storytellers,
	...lab,
	...about,
	...faq,
	...helper,
	...plans,
	...support,
	...showcase,
	...tour,
	...developers,
	...downloads,
	...publicGames,
	...schedule,
	...trickDesigner,
	...trickGames,
	...wordGames,
	...oneNight,
	...electionDesigner,
	...gameFlow,
	...nightDesigner,
	...wordDesigner,
	...roundDesigner,
	...roundPages,
	...roomsDesigner,
	...roundTests,
	...dealDesigner,
	...tableDesigner,
	...together,
	...elections,
	...openTable,
	...tableMaker,
	...secretChoice,
	...nominationVote,
	...events,
	...news,
	...none,
	...narrator,
	...voice,
	...besideCall,
	...voiceChannels,
	...stream,
	...printExport,
	...tableExport,
	...tableImport,
	...pictures,
	...words,
	...workshop,
	...art,
	...achievements,
	...languages,
	...laurels,
	...themes,
	...converters,
	...contribute,
	...credits,
	...backgroundBuilder,
	...laurelBuilder,
	...layers,
	...nominationClock,
	...diceSets,
	...apiKeys,
	...webhooks,
	...twoRooms,
	...table,
	...search
} as const satisfies Catalog;
