import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SexTypeShort } from "../../constants/StringConstants";
import { Badge } from "../../types/Badge";
import { AffectionSheet } from "../../types/AffectionSheet";

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandProfilePacketReq extends CrowniclesPacket {
	askedPlayer!: {
		rank?: number;
		keycloakId?: string;
	};
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandProfilePlayerNotFound extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandProfilePacketRes extends CrowniclesPacket {
	keycloakId!: string;

	playerData!: {
		stats?: {
			energy: {
				value: number;
				max: number;
			};
			attack: number;
			defense: number;
			speed: number;
			breath: {
				base: number;
				max: number;
				regen: number;
			};
		};
		missions: {
			gems: number;
			campaignProgression: number;
		};
		rank: {
			unranked: boolean;
			rank: number;
			numberOfPlayers: number;
			score: number;
		};
		effect: {
			healed: boolean;
			timeLeft: number;
			effect: string;
			hasTimeDisplay: boolean;
		};

		affection?: {
			id: string;
			timeLeft: number;
			pendingTrigger?: AffectionSheet["pendingTrigger"];
		};

		/** How far a dead player has rested: the health they would come back with now, and when it will be whole */
		rest?: {
			health: number;
			fullRecoveryAt: number;
		};
		classId?: number;
		fightRanking?: {
			glory: number;
			gloryRank: number;
			numberOfFighters: number;
			league: number;
		};
		guild?: string;
		destinationId?: number;
		mapTypeId?: string;

		/** Several map types exist both on the continent and on the PvE island */
		isOnPveIsland?: boolean;
		pet?: {
			typeId: number;
			sex: SexTypeShort;
			rarity: number;
			nickname: string;
			iridescent?: boolean;
		};
		color?: string;
		level: number;
		badges: Badge[];
		health: {
			value: number;
			max: number;
		};
		experience: {
			value: number;
			max: number;
		};
		money: number;

		// Debt owed at the notary since a death, present while it is not repaid
		debt?: number;
		tokens?: {
			value: number;
			max: number;
		};
		kingChallengeTier: number;
		cooking?: {
			level: number;
			grade: string;
			experience: {
				value: number;
				max: number;
			};
		};
	};
}
