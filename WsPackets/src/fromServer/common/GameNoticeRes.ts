import { FromServerPacket } from "../FromServerPacket";
import { PetFood } from "../../objects/PetFood";
import { PetSex } from "../../objects/OwnedPet";

export const GAME_NOTICES = {
	PET_RECEIVED: "petReceived",
	GUILD_LEVEL_UP: "guildLevelUp",
	MISSIONS_EXPIRED: "missionsExpired",
	ISLAND_FAINTED: "islandFainted",
	GUILD_FOOD_RECEIVED: "guildFoodReceived",
	GUILD_FOOD_LOST: "guildFoodLost"
} as const;

/** Where a pet just received went: with the player, in the shelter, or away for lack of room. */
export const RECEIVED_PET_PLACES = {
	PLAYER: "player",
	SHELTER: "shelter",
	NOWHERE: "nowhere"
} as const;
export type ReceivedPetPlace = typeof RECEIVED_PET_PLACES[keyof typeof RECEIVED_PET_PLACES];

export type GameNotice =
	| {
		type: typeof GAME_NOTICES.PET_RECEIVED;
		petTypeId: number;
		petSex: PetSex;
		place: ReceivedPetPlace;
		iridescent?: boolean;

		/** Absent from a server older than the app. */
		petRarity?: number;
	}
	| {
		type: typeof GAME_NOTICES.GUILD_LEVEL_UP; guildName: string; level: number;
	}
	| {
		type: typeof GAME_NOTICES.MISSIONS_EXPIRED; count: number;
	}
	| {
		type: typeof GAME_NOTICES.ISLAND_FAINTED; moneyLost: number; guildPointsLost: number;
	}
	| {
		type: typeof GAME_NOTICES.GUILD_FOOD_RECEIVED | typeof GAME_NOTICES.GUILD_FOOD_LOST; food: PetFood; quantity: number;
	};

/** Something that happened to the player on the side of what they asked for, told in passing. */
export class GameNoticeRes extends FromServerPacket {
	public static readonly wireName = "GameNoticeRes";

	notice!: GameNotice;
}
