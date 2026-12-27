import { FighterAffection } from "../../../objects/Fight";
import { RespawnCharges } from "../../../objects/PlayerUtility";
import { ReactionCollectorDataKind } from "../ReactionCollectorProtocol";

declare module "../ReactionCollectorProtocol" {
	interface ReactionCollectorDataPayloads {
		unlockPlayer: {
			price: number; playerName?: string;
		};
		joinBoat: {
			price: number;
			energy: {
				current: number; max: number;
			};

			/** Points the trip left behind earns at the very least; a server of before it does not tell. */
			guaranteedScore?: number;

			/** What the affection of the player will do in the fights of the island. */
			affection?: FighterAffection;
		};

		/** Coming back to life now, or resting longer: refusing keeps resting. */
		respawn: RespawnCharges & {
			health: number;
			maxHealth: number;
			fullRecoveryAt: number;

			/** The alteration of the lethal blow, given back with the life. */
			alterationId?: string;
		};
	}
}
export const PLAYER_UTILITY_DATA_KINDS = {
	UNLOCK: "unlockPlayer", BOAT: "joinBoat", RESPAWN: "respawn"
} as const satisfies Record<string, ReactionCollectorDataKind>;
