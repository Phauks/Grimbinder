/**
 * How to write a game mode or special rule file (Trevor, 2026-10-18: instructions that cover every aspect of
 * the format, kept up to date at all times). The guide on the Import box is
 * drawn from this, and `format-guide.test.ts` fails when a part, field or kind the format
 * uses isn't described here.
 */

export type { GuideField, GuideKind, GuideSection } from './guide-fields.ts';
export * from './mode-guide.ts';
export * from './rule-guide.ts';
export * from './game-guide.ts';
export * from './election-guide.ts';
export * from './night-guide.ts';
export * from './word-guide.ts';
export * from './ask-guide.ts';
export * from './place-guide.ts';
export * from './bluff-guide.ts';
export * from './rooms-guide.ts';
export * from './quick-guide.ts';
export * from './trick-guide.ts';
