/** The seats taking characters from the bag, and the Travellers the town knows about. */
export function dealtSeats(seats: readonly { traveller?: string }[]): {
	dealt: number;
	travellers: number;
} {
	const travellers = seats.filter((s) => s.traveller).length;
	return { dealt: seats.length - travellers, travellers };
}
