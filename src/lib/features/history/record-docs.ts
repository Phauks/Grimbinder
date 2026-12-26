/**
 * What History keeps besides the saved games, as account documents
 * (`records-sync.svelte.ts`): campaigns, sets of towns, the records of games played
 * without a board, and the games they played in.
 */
import { GAME_RECORD_VERSION, type GameRecord } from '#lib/core/stats/record.ts';
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';
import { isCampaign, type Campaign } from '#lib/features/modes/campaigns.ts';
import { isTownGroup, type TownGroup } from '#lib/features/modes/town-groups.ts';
import { isPlayedGame, type PlayedGame } from '#lib/core/protocol/history/played-game.ts';
import { isTableRecord } from './table-record-list.ts';

export type HistoryItem =
	| { type: 'campaign'; item: Campaign }
	| { type: 'towns'; item: TownGroup }
	| { type: 'table'; item: GameRecord }
	| { type: 'played'; item: PlayedGame };

export interface HistoryLists {
	campaigns: readonly Campaign[];
	towns: readonly TownGroup[];
	tables: readonly GameRecord[];
	played: readonly PlayedGame[];
}

export const historyItems = ({ campaigns, towns, tables, played }: HistoryLists): HistoryItem[] => [
	...campaigns.map((item): HistoryItem => ({ type: 'campaign', item })),
	...towns.map((item): HistoryItem => ({ type: 'towns', item })),
	...tables.map((item): HistoryItem => ({ type: 'table', item })),
	...played.map((item): HistoryItem => ({ type: 'played', item }))
];

/** The item in a body: undefined for a newer build's, null for a record in an old format. */
export function fromBody(body: unknown): HistoryItem | undefined | null {
	const { type, item } = (body ?? {}) as { type?: unknown; item?: unknown };
	if (type === 'campaign') return isCampaign(item) ? { type, item } : undefined;
	if (type === 'towns') return isTownGroup(item) ? { type, item } : undefined;
	if (type === 'played') return isPlayedGame(item) ? { type, item } : undefined;
	if (type !== 'table') return undefined;
	if (isTableRecord(item)) return { type, item };
	const version = (item as Partial<GameRecord> | undefined)?.recordVersion;
	return typeof version === 'number' && version < GAME_RECORD_VERSION ? null : undefined;
}

export function docId({ type, item }: HistoryItem): string {
	switch (type) {
		case 'campaign':
			return docIdFor('campaign-', item.campaignId);
		case 'towns':
			return docIdFor('towns-', item.groupId);
		case 'table':
			return docIdFor('table-', item.gameId);
		case 'played':
			return docIdFor('played-', item.gameId);
	}
}
