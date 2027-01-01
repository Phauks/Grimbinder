import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { questionBoard } from '#lib/core/rulings/question-board.ts';
import { APP_GAMES } from '#lib/core/data/games/app-games.ts';
import { MAX_POST_TITLE, type ForumPostRequest } from '#lib/core/forum/forum.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { gamePhase, opensWithDay } from '#lib/core/rules/game-phase.ts';
import type { SharedGrimoire } from '#lib/core/sync/room.ts';
import { gameStarts, nightUnderway, nightViews } from '#lib/features/board/game-progress.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';
import { storedNotes } from '#lib/features/room/board-notes.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { parseSeatLayout } from '#lib/ui/seating/seat-layout.ts';
import { EMPTY_ROOM_MAP } from '#lib/ui/seating/room-map.ts';
import { knownGameId } from './known-games.ts';
import type { RulingQuestion } from '#lib/core/protocol/rulings/rulings-protocol.ts';

/** "3 minutes ago". */
export function agoText(at: number, now = Date.now()): string {
	const minutes = Math.floor(Math.max(0, now - at) / 60_000);
	if (minutes < 60) return intl.relative(0 - minutes, 'minute');
	const hours = Math.floor(minutes / 60);
	return hours < 24 ? intl.relative(-hours, 'hour') : intl.relative(-Math.floor(hours / 24), 'day');
}

/** "First Round · 8 players · Night 2". */
export function aboutGame({
	game,
	players,
	phase
}: Pick<RulingQuestion, 'game' | 'players' | 'phase'>): string {
	return [
		game,
		players ? t('rulings.players', { count: players }) : '',
		phase ? phaseText(phase) : ''
	]
		.filter(Boolean)
		.join(' · ');
}

/** What the app says about the game beside a question. */
export function gameFacts({
	game
}: OpenGame): Pick<RulingQuestion, 'game' | 'gameId' | 'players' | 'phase'> {
	const days = game.pastDays.length;
	const phase = gamePhase(days, {
		begun: gameStarts.read(game.gameId) !== undefined,
		nightUnderway: nightUnderway(nightViews.read(game.gameId), days, false),
		dayFirst: opensWithDay(game)
	});
	return {
		game: game.script.meta?.name ?? '',
		gameId: knownGameId(rulesetOf(game.script).id),
		players: game.seating.length,
		...(phase.kind !== 'setup' && { phase })
	};
}

/**
 * A question as a post on the forum's Rulings board: its words are the title, with the answers to
 * choose from and the game below, or in full there when they are too long for one.
 */
export function forumPost(
	question: string,
	picks: readonly string[],
	facts: ReturnType<typeof gameFacts>
): Partial<ForumPostRequest> {
	const text = question.trim();
	const fits = text.length <= MAX_POST_TITLE && !text.includes('\n');
	const short = text.slice(0, MAX_POST_TITLE - 1).replace(/\s+/g, ' ');
	return {
		board: 'rulings',
		game: APP_GAMES.find(({ id }) => knownGameId(id) === facts.gameId)?.id,
		title: fits ? text : `${short.slice(0, short.lastIndexOf(' ') + 1 || undefined).trim()}…`,
		text: [
			fits ? '' : text,
			picks.length ? intl.list(picks, { type: 'disjunction' }) : '',
			aboutGame(facts)
		]
			.filter(Boolean)
			.join('\n\n')
	};
}

/** The board as it goes with a question: characters and reminders where this device draws them. */
export function boardToSend({ game }: OpenGame): string {
	const notes = storedNotes(game.gameId);
	const saved = questionBoard(game, 'ruling' as typeof game.gameId, (number) =>
		t('rulings.seat', { number })
	);
	return JSON.stringify({
		saved: saved as unknown as SharedGrimoire['saved'],
		...notes,
		// The Storyteller's room, with whatever stands in it, stays theirs.
		layout: { ...parseSeatLayout(notes.layout), map: EMPTY_ROOM_MAP }
	} satisfies SharedGrimoire);
}
