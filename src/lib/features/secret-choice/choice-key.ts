import type { SecretChoiceView } from '#lib/core/sync/room.ts';

/** One playing of a choice: played again, it is another. */
export const choiceKey = (choice: SecretChoiceView | undefined): string | undefined =>
	choice && `${choice.id}:${choice.round}`;
