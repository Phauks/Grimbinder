/** The looks the book of a game's screen comes in, in the order Theme shows them (looks.ts). */
export const BOOK_LOOKS = ['oxblood', 'saddle', 'green', 'midnight', 'black'] as const;
export type BookLook = (typeof BOOK_LOOKS)[number];

export const DEFAULT_BOOK_LOOK: BookLook = 'oxblood';
