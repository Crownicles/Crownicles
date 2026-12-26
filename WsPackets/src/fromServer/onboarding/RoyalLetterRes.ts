import { FromServerPacket } from "../FromServerPacket";

/** Pushed by a report during the newcomer's first week; its gifts are already credited. */
export class RoyalLetterRes extends FromServerPacket {
	public static readonly wireName = "RoyalLetterRes";

	/** From 1 to `letters`. */
	public letter!: number;

	public letters!: number;

	public tokens!: number;

	public money!: number;

	public gems!: number;

	/** The player's place in the ranking of the Contest, once ranked. */
	public ranking?: {
		rank: number;
		rankedPlayers: number;
	};
}
