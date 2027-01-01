/** What a finder's worker is told: its model once, then a picture each time the last is answered. */
export type FinderJob = { model: string } | { picture: ImageBitmap };

/** What it found and how long that took it, in ms; or that it can't. */
export type FinderAnswer<Found> = { found: Found; cost: number } | { failed: string };
