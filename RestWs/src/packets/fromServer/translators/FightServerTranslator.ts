import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandFightIntroduceFightersPacket } from "../../../../../Lib/src/packets/fights/FightIntroductionPacket";
import { CommandFightStatusPacket } from "../../../../../Lib/src/packets/fights/FightStatusPacket";
import {
	FightFighterSnapshot, FightStatusSnapshot
} from "../../../../../Lib/src/types/FightStatusSnapshot";
import { CommandFightHistoryItemPacket } from "../../../../../Lib/src/packets/fights/FightHistoryItemPacket";
import { CommandFightEndOfFightPacket } from "../../../../../Lib/src/packets/fights/EndOfFightPacket";
import { FightRewardPacket } from "../../../../../Lib/src/packets/fights/FightRewardPacket";
import { KingGuardFightRewardPacket } from "../../../../../Lib/src/packets/fights/KingGuardFightRewardPacket";
import { AIFightActionChoosePacket } from "../../../../../Lib/src/packets/fights/AIFightActionChoosePacket";
import { BuggedFightPacket } from "../../../../../Lib/src/packets/fights/BuggedFightPacket";
import {
	CommandFightNotEnoughEnergyPacketRes, CommandFightOpponentsNotFoundPacket, CommandFightRefusePacketRes, CommandFightResumeRes
} from "../../../../../Lib/src/packets/commands/CommandFightPacket";
import { CommandFriendlyFightErrorPacketRes } from "../../../../../Lib/src/packets/commands/CommandFriendlyFightPacket";
import { CommandReportMonsterRewardRes } from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	FightIntroductionRes, FightStatusRes, FightLogRes, FightEndRes, FightRewardRes, FightWaitRes, FightErrorRes, FightResumeRes, FightMonsterRewardRes, FriendlyFightErrorRes
} from "../../../../../WsPackets/src/fromServer/fight/FightRes";
import {
	FIGHT_ERRORS, FightError, FightFighter, FightRankingChange, FightReward, FightStatus
} from "../../../../../WsPackets/src/objects/Fight";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { fightParticipant } from "../FightDisplay";

function failure(error: FightError): Promise<FightErrorRes> {
	return asyncMakeFromServerPacket(FightErrorRes, { error });
}

async function fighterStatus(context: PacketContext, fighter: FightFighterSnapshot): Promise<FightFighter> {
	const {
		keycloakId: _keycloakId, monsterId: _monsterId, ...details
	} = fighter;
	return {
		...await fightParticipant(context, fighter), ...details
	};
}

async function statusSnapshot(context: PacketContext, snapshot: FightStatusSnapshot): Promise<FightStatus> {
	return {
		fightId: snapshot.fightId,
		numberOfTurn: snapshot.numberOfTurn,
		maxNumberOfTurn: snapshot.maxNumberOfTurn,
		activeFighter: await fighterStatus(context, snapshot.activeFighter),
		defendingFighter: await fighterStatus(context, snapshot.defendingFighter)
	};
}

async function rankingChange(context: PacketContext, fighter: FightRewardPacket["player1"]): Promise<FightRankingChange> {
	const {
		keycloakId, ...ranking
	} = fighter;
	return {
		...await fightParticipant(context, { keycloakId }), ...ranking
	};
}

type PetLoveChange = NonNullable<FightRewardPacket["petLoveChange"]>;

/** The pet love change concerns one fighter only: the other side of the fight is not told about it. */
function ownPetLoveChange(context: PacketContext, petLoveChange: PetLoveChange | undefined): Pick<FightReward, "petLoveChange"> {
	return petLoveChange && petLoveChange.keycloakId === context.keycloakId
		? { petLoveChange: {
			loveChange: petLoveChange.loveChange,
			reactionType: petLoveChange.reactionType,
			petId: petLoveChange.petId,
			petSex: petLoveChange.petSex,
			petNickname: petLoveChange.petNickname
		} }
		: {};
}

export default class FightServerTranslator {
	@fromServerTranslator(CommandFightResumeRes, FightResumeRes)
	public static resume(_context: PacketContext, packet: CommandFightResumeRes): Promise<FightResumeRes> {
		return asyncMakeFromServerPacket(FightResumeRes, { active: packet.active });
	}

	@fromServerTranslator(CommandFightIntroduceFightersPacket, FightIntroductionRes)
	public static async introduction(context: PacketContext, packet: CommandFightIntroduceFightersPacket): Promise<FightIntroductionRes> {
		return asyncMakeFromServerPacket(FightIntroductionRes, { introduction: {
			fightId: packet.fightId,
			initiator: await fightParticipant(context, { keycloakId: packet.fightInitiatorKeycloakId }),
			opponent: await fightParticipant(context, {
				keycloakId: packet.fightOpponentKeycloakId, monsterId: packet.fightOpponentMonsterId
			}),
			initiatorActions: packet.fightInitiatorActions,
			opponentActions: packet.fightOpponentActions,
			...packet.fightInitiatorPet ? { initiatorPet: packet.fightInitiatorPet } : {},
			...packet.fightOpponentPet ? { opponentPet: packet.fightOpponentPet } : {},
			...packet.fightInitiatorAffection ? { initiatorAffection: packet.fightInitiatorAffection } : {},
			...packet.fightOpponentAffection ? { opponentAffection: packet.fightOpponentAffection } : {},
			...packet.friendly ? { friendly: true } : {},
			...packet.levelCap === undefined ? {} : { levelCap: packet.levelCap }
		} });
	}

	@fromServerTranslator(CommandFightStatusPacket, FightStatusRes)
	public static async status(context: PacketContext, packet: CommandFightStatusPacket): Promise<FightStatusRes> {
		return asyncMakeFromServerPacket(FightStatusRes, { status: await statusSnapshot(context, packet) });
	}

	@fromServerTranslator(CommandFightHistoryItemPacket, FightLogRes)
	public static async log(context: PacketContext, packet: CommandFightHistoryItemPacket): Promise<FightLogRes> {
		const {
			fighterKeycloakId, monsterId, stateAfter, ...details
		} = packet;
		return asyncMakeFromServerPacket(FightLogRes, { entry: {
			...details,
			...stateAfter ? { stateAfter: await statusSnapshot(context, stateAfter) } : {},
			fighter: await fightParticipant(context, {
				keycloakId: fighterKeycloakId, monsterId
			})
		} });
	}

	@fromServerTranslator(CommandFightEndOfFightPacket, FightEndRes)
	public static async ended(context: PacketContext, packet: CommandFightEndOfFightPacket): Promise<FightEndRes> {
		return asyncMakeFromServerPacket(FightEndRes, { result: {
			winner: {
				...await fightParticipant(context, packet.winner), finalEnergy: packet.winner.finalEnergy, maxEnergy: packet.winner.maxEnergy
			},
			loser: {
				...await fightParticipant(context, packet.looser), finalEnergy: packet.looser.finalEnergy, maxEnergy: packet.looser.maxEnergy
			},
			...packet.looser.outOfTime && packet.looser.keycloakId === context.keycloakId ? { outOfTime: true } : {},
			draw: packet.draw,
			turns: packet.turns
		} });
	}

	@fromServerTranslator(FightRewardPacket, FightRewardRes)
	public static async reward(context: PacketContext, packet: FightRewardPacket): Promise<FightRewardRes> {
		return asyncMakeFromServerPacket(FightRewardRes, { reward: {
			points: packet.points,
			money: packet.money,
			...packet.moneyBlessingBonus ? { moneyBlessingBonus: packet.moneyBlessingBonus } : {},
			draw: packet.draw,
			won: packet.winnerKeycloakId === context.keycloakId,
			player1: await rankingChange(context, packet.player1),
			player2: await rankingChange(context, packet.player2),
			...ownPetLoveChange(context, packet.petLoveChange)
		} });
	}

	@fromServerTranslator(KingGuardFightRewardPacket, FightRewardRes)
	public static kingGuardReward(context: PacketContext, packet: KingGuardFightRewardPacket): Promise<FightRewardRes> {
		return asyncMakeFromServerPacket(FightRewardRes, { reward: {
			points: packet.points,
			money: packet.money,
			...packet.moneyBlessingBonus ? { moneyBlessingBonus: packet.moneyBlessingBonus } : {},
			kingGuard: packet.guard,
			draw: packet.draw,
			won: packet.won,
			...ownPetLoveChange(context, packet.petLoveChange)
		} });
	}

	@fromServerTranslator(CommandReportMonsterRewardRes, FightMonsterRewardRes)
	public static monsterReward(_context: PacketContext, packet: CommandReportMonsterRewardRes): Promise<FightMonsterRewardRes> {
		return asyncMakeFromServerPacket(FightMonsterRewardRes, { reward: {
			money: packet.money,
			...packet.moneyBlessingBonus ? { moneyBlessingBonus: packet.moneyBlessingBonus } : {},
			experience: packet.experience,
			guildXp: packet.guildXp,
			guildPoints: packet.guildPoints,
			...packet.petReaction ? { petReaction: packet.petReaction } : {},
			...packet.materialLoot?.length ? { materialLoot: packet.materialLoot } : {},
			...packet.discoveredRecipe ? { discoveredRecipe: packet.discoveredRecipe } : {},
			...packet.bossRecord ? { bossRecord: packet.bossRecord } : {}
		} });
	}

	@fromServerTranslator(AIFightActionChoosePacket, FightWaitRes)
	public static wait(_context: PacketContext, packet: AIFightActionChoosePacket): Promise<FightWaitRes> { return asyncMakeFromServerPacket(FightWaitRes, { ...packet }); }

	@fromServerTranslator(CommandFightNotEnoughEnergyPacketRes, FightErrorRes)
	public static energy(_context: PacketContext, _packet: CommandFightNotEnoughEnergyPacketRes): Promise<FightErrorRes> { return failure(FIGHT_ERRORS.ENERGY); }

	@fromServerTranslator(CommandFightOpponentsNotFoundPacket, FightErrorRes)
	public static noOpponent(_context: PacketContext, _packet: CommandFightOpponentsNotFoundPacket): Promise<FightErrorRes> { return failure(FIGHT_ERRORS.NO_OPPONENT); }

	@fromServerTranslator(CommandFightRefusePacketRes, FightErrorRes)
	public static refused(_context: PacketContext, _packet: CommandFightRefusePacketRes): Promise<FightErrorRes> { return failure(FIGHT_ERRORS.REFUSED); }

	@fromServerTranslator(CommandFriendlyFightErrorPacketRes, FriendlyFightErrorRes)
	public static friendlyError(_context: PacketContext, packet: CommandFriendlyFightErrorPacketRes): Promise<FriendlyFightErrorRes> {
		return asyncMakeFromServerPacket(FriendlyFightErrorRes, { error: packet.error });
	}

	@fromServerTranslator(BuggedFightPacket, FightErrorRes)
	public static bugged(_context: PacketContext, _packet: BuggedFightPacket): Promise<FightErrorRes> { return failure(FIGHT_ERRORS.BUGGED); }
}
