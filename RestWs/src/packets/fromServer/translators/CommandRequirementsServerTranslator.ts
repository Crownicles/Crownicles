import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementLevelPacket } from "../../../../../Lib/src/packets/commands/requirements/RequirementLevelPacket";
import { RequirementEffectPacket } from "../../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { RequirementWherePacket } from "../../../../../Lib/src/packets/commands/requirements/RequirementWherePacket";
import { RequirementGuildNeededPacket } from "../../../../../Lib/src/packets/commands/requirements/RequirementGuildNeededPacket";
import { CommandRejected } from "../../../../../WsPackets/src/fromServer/common/CommandRejected";
import {
	COMMAND_REJECTIONS, UNAVAILABILITY_CAUSES, UnavailabilityCause
} from "../../../../../WsPackets/src/objects/CommandRejection";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	ErrorBannedPacket, ErrorInternalPacket, ErrorMaintenancePacket, ErrorMoneyFrozenByDebtPacket, ErrorResetIsNow, ErrorSeasonEndIsNow
} from "../../../../../Lib/src/packets/commands/ErrorPacket";
import { affectionSheet } from "../AffectionDisplay";

function unavailable(cause: UnavailabilityCause): Promise<CommandRejected> {
	return asyncMakeFromServerPacket(CommandRejected, { rejection: {
		type: COMMAND_REJECTIONS.UNAVAILABLE, cause
	} });
}

export default class CommandRequirementsServerTranslator {
	@fromServerTranslator(RequirementGuildNeededPacket, CommandRejected)
	public static guild(_context: PacketContext, _packet: RequirementGuildNeededPacket): Promise<CommandRejected> {
		return asyncMakeFromServerPacket(CommandRejected, { rejection: { type: COMMAND_REJECTIONS.GUILD } });
	}

	@fromServerTranslator(RequirementLevelPacket, CommandRejected)
	public static level(_context: PacketContext, packet: RequirementLevelPacket): Promise<CommandRejected> {
		return asyncMakeFromServerPacket(CommandRejected, { rejection: {
			type: COMMAND_REJECTIONS.LEVEL, requiredLevel: packet.requiredLevel
		} });
	}

	@fromServerTranslator(RequirementEffectPacket, CommandRejected)
	public static effect(_context: PacketContext, packet: RequirementEffectPacket): Promise<CommandRejected> {
		return asyncMakeFromServerPacket(CommandRejected, { rejection: {
			type: COMMAND_REJECTIONS.EFFECT,
			currentEffectId: packet.currentEffectId,
			remainingTime: packet.remainingTime,
			...packet.affectionRefusal ? { affectionRefusal: packet.affectionRefusal } : {},
			...packet.affectionSheet ? { affectionSheet: affectionSheet(packet.affectionSheet) } : {},
			...packet.exits?.length ? { exits: packet.exits } : {}
		} });
	}

	@fromServerTranslator(ErrorMoneyFrozenByDebtPacket, CommandRejected)
	public static debt(_context: PacketContext, packet: ErrorMoneyFrozenByDebtPacket): Promise<CommandRejected> {
		return asyncMakeFromServerPacket(CommandRejected, { rejection: {
			type: COMMAND_REJECTIONS.DEBT, debt: packet.debt
		} });
	}

	@fromServerTranslator(RequirementWherePacket, CommandRejected)
	public static location(_context: PacketContext, _packet: RequirementWherePacket): Promise<CommandRejected> {
		return asyncMakeFromServerPacket(CommandRejected, { rejection: { type: COMMAND_REJECTIONS.LOCATION } });
	}

	@fromServerTranslator(ErrorMaintenancePacket, CommandRejected)
	public static maintenance(_context: PacketContext, _packet: ErrorMaintenancePacket): Promise<CommandRejected> {
		return unavailable(UNAVAILABILITY_CAUSES.MAINTENANCE);
	}

	@fromServerTranslator(ErrorResetIsNow, CommandRejected)
	public static reset(_context: PacketContext, _packet: ErrorResetIsNow): Promise<CommandRejected> {
		return unavailable(UNAVAILABILITY_CAUSES.RESET);
	}

	@fromServerTranslator(ErrorSeasonEndIsNow, CommandRejected)
	public static seasonEnd(_context: PacketContext, _packet: ErrorSeasonEndIsNow): Promise<CommandRejected> {
		return unavailable(UNAVAILABILITY_CAUSES.SEASON_END);
	}

	@fromServerTranslator(ErrorBannedPacket, CommandRejected)
	public static banned(_context: PacketContext, _packet: ErrorBannedPacket): Promise<CommandRejected> {
		return unavailable(UNAVAILABILITY_CAUSES.BANNED);
	}

	@fromServerTranslator(ErrorInternalPacket, CommandRejected)
	public static internal(_context: PacketContext, _packet: ErrorInternalPacket): Promise<CommandRejected> {
		return unavailable(UNAVAILABILITY_CAUSES.INTERNAL);
	}
}
