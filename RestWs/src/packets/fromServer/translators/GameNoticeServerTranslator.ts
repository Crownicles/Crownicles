import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerReceivePetPacket } from "../../../../../Lib/src/packets/events/PlayerReceivePetPacket";
import { GuildLevelUpPacket } from "../../../../../Lib/src/packets/events/GuildLevelUpPacket";
import { MissionsExpiredPacket } from "../../../../../Lib/src/packets/events/MissionsExpiredPacket";
import { PlayerLeavePveIslandPacket } from "../../../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import { GiveFoodToGuildPacket } from "../../../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { NoFoodSpaceInGuildPacket } from "../../../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import { PetConstants } from "../../../../../Lib/src/constants/PetConstants";
import { PetFood } from "../../../../../WsPackets/src/objects/PetFood";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	GAME_NOTICES, GameNotice, GameNoticeRes, RECEIVED_PET_PLACES, ReceivedPetPlace
} from "../../../../../WsPackets/src/fromServer/common/GameNoticeRes";

function tell(notice: GameNotice): Promise<GameNoticeRes> {
	return asyncMakeFromServerPacket(GameNoticeRes, { notice });
}

function placeOf(packet: PlayerReceivePetPacket): ReceivedPetPlace {
	if (packet.giveInGuild) {
		return RECEIVED_PET_PLACES.SHELTER;
	}
	return packet.giveInPlayerInv ? RECEIVED_PET_PLACES.PLAYER : RECEIVED_PET_PLACES.NOWHERE;
}

export default class GameNoticeServerTranslator {
	@fromServerTranslator(PlayerReceivePetPacket, GameNoticeRes)
	public static pet(_context: PacketContext, packet: PlayerReceivePetPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.PET_RECEIVED, petTypeId: packet.petTypeId, petSex: packet.petSex, petRarity: packet.petRarity, place: placeOf(packet), ...packet.iridescent ? { iridescent: true } : {}
		});
	}

	@fromServerTranslator(GuildLevelUpPacket, GameNoticeRes)
	public static guildLevel(_context: PacketContext, packet: GuildLevelUpPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.GUILD_LEVEL_UP, guildName: packet.guildName, level: packet.level
		});
	}

	@fromServerTranslator(MissionsExpiredPacket, GameNoticeRes)
	public static missions(_context: PacketContext, packet: MissionsExpiredPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.MISSIONS_EXPIRED, count: packet.missions.length
		});
	}

	@fromServerTranslator(PlayerLeavePveIslandPacket, GameNoticeRes)
	public static island(_context: PacketContext, packet: PlayerLeavePveIslandPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.ISLAND_FAINTED, moneyLost: packet.moneyLost, guildPointsLost: packet.guildPointsLost
		});
	}

	@fromServerTranslator(GiveFoodToGuildPacket, GameNoticeRes)
	public static food(_context: PacketContext, packet: GiveFoodToGuildPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.GUILD_FOOD_RECEIVED, food: PetConstants.PET_FOOD_BY_ID[packet.selectedFoodIndex] as PetFood, quantity: packet.quantity
		});
	}

	@fromServerTranslator(NoFoodSpaceInGuildPacket, GameNoticeRes)
	public static foodLost(_context: PacketContext, packet: NoFoodSpaceInGuildPacket): Promise<GameNoticeRes> {
		return tell({
			type: GAME_NOTICES.GUILD_FOOD_LOST, food: packet.food as PetFood, quantity: packet.quantity
		});
	}
}
