/**
 * Campaigns, sets of towns, the records of games played without a board and the games someone
 * played in follow the signed-in account (Trevor, 2026-12-18: "account sync should sync
 * everything"), so History is the same on every device. Saved games are their own kind (`game/sync/`).
 *
 * Both devices changing one: the later save wins. A record never changes once written, and a
 * campaign only grows.
 */
import { syncedList } from '#lib/features/account/sync/synced-list.svelte.ts';
import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
import { campaignList } from '#lib/features/modes/campaigns.ts';
import { townGroupList } from '#lib/features/modes/town-groups.ts';
import {
	docId,
	fromBody,
	historyItems,
	type HistoryItem,
	type HistoryLists
} from './record-docs.ts';
import { playedGameList } from './played-game-list.ts';
import { tableRecordList } from './table-record-list.ts';

const lists = (): HistoryLists => ({
	campaigns: campaignList.read(),
	towns: townGroupList.read(),
	tables: tableRecordList.read(),
	played: playedGameList.read()
});

const sync = syncedList<HistoryItem>({
	kind: 'record',
	linkedKey: 'grim-games:records-linked',
	setAsideKey: 'grim-games:records-before-sync',
	docId,
	toBody: (item) => item,
	fromBody,
	conflict: { merge: (_base, mine) => mine },
	current: () => historyItems(lists()),
	show(next) {
		campaignList.show(next.flatMap((h) => (h.type === 'campaign' ? [h.item] : [])));
		townGroupList.show(next.flatMap((h) => (h.type === 'towns' ? [h.item] : [])));
		tableRecordList.show(next.flatMap((h) => (h.type === 'table' ? [h.item] : [])));
		playedGameList.show(next.flatMap((h) => (h.type === 'played' ? [h.item] : [])));
		arrivedGames.add([]);
	}
});

campaignList.onChange((before, campaigns) =>
	sync.changed(
		historyItems({ ...lists(), campaigns: before }),
		historyItems({ ...lists(), campaigns })
	)
);
townGroupList.onChange((before, towns) =>
	sync.changed(historyItems({ ...lists(), towns: before }), historyItems({ ...lists(), towns }))
);
tableRecordList.onChange((before, tables) =>
	sync.changed(historyItems({ ...lists(), tables: before }), historyItems({ ...lists(), tables }))
);
playedGameList.onChange((before, played) =>
	sync.changed(historyItems({ ...lists(), played: before }), historyItems({ ...lists(), played }))
);
