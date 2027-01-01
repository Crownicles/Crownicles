import { ReactionCollectorUnlockData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorUnlock";
import { ReactionCollectorJoinBoatData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorJoinBoat";
import { ReactionCollectorRespawnData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { PLAYER_UTILITY_DATA_KINDS } from "../../../../../../WsPackets/src/fromServer/collectors";
import {
	DataMapping, defineDataMapping
} from "../CollectorMapping";

export const playerUtilityDataMappings: DataMapping[] = [
	defineDataMapping(ReactionCollectorUnlockData, PLAYER_UTILITY_DATA_KINDS.UNLOCK, data => ({ price: data.price })),
	defineDataMapping(ReactionCollectorJoinBoatData, PLAYER_UTILITY_DATA_KINDS.BOAT, data => ({
		price: data.price,
		energy: data.energy,
		...data.affection ? { affection: data.affection } : {},
		...data.guaranteedScore === undefined ? {} : { guaranteedScore: data.guaranteedScore }
	})),
	defineDataMapping(ReactionCollectorRespawnData, PLAYER_UTILITY_DATA_KINDS.RESPAWN, data => ({
		health: data.health,
		maxHealth: data.maxHealth,
		fullRecoveryAt: data.fullRecoveryAt,
		lostScore: data.lostScore,
		repairBill: data.repairBill,
		paidMoney: data.paidMoney,
		debtAdded: data.debtAdded,
		debtErased: data.debtErased,
		debt: data.debt,
		...data.alterationId ? { alterationId: data.alterationId } : {}
	}))
];
