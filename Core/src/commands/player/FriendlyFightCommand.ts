import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player, { Players } from "../../core/database/game/models/Player";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CommandFriendlyFightErrorPacketRes,
	CommandFriendlyFightPacketReq,
	FRIENDLY_FIGHT_ERRORS,
	FriendlyFightError
} from "../../../../Lib/src/packets/commands/CommandFriendlyFightPacket";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { ClassDataController } from "../../data/Class";
import { PlayerFighter } from "../../core/fights/fighter/PlayerFighter";
import { AiPlayerFighter } from "../../core/fights/fighter/AiPlayerFighter";
import { FightController } from "../../core/fights/FightController";
import { FightOvertimeBehavior } from "../../core/fights/FightOvertimeBehavior";
import { crowniclesInstance } from "../../app";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

/**
 * Log the friendly fight once it is over, without any reward nor glory change
 * @param fight
 */
async function friendlyFightEndCallback(fight: FightController): Promise<void> {
	await crowniclesInstance?.logsDatabase.logFight(fight);
}

/**
 * Check that the asked opponent can be fought, returning the reason why not otherwise
 * @param player
 * @param opponent
 */
function getOpponentError(player: Player, opponent: Player): FriendlyFightError | null {
	if (!opponent.hasStartedToPlay()) {
		return FRIENDLY_FIGHT_ERRORS.OPPONENT_NOT_FOUND;
	}
	if (opponent.id === player.id) {
		return FRIENDLY_FIGHT_ERRORS.SELF_FIGHT;
	}
	if (opponent.level < FightConstants.REQUIRED_LEVEL) {
		return FRIENDLY_FIGHT_ERRORS.OPPONENT_LEVEL_TOO_LOW;
	}
	return null;
}

export default class FriendlyFightCommand {
	@commandRequires(CommandFriendlyFightPacketReq, {
		action: BLOCKABLE_ACTIONS.FRIENDLY_FIGHT,
		notBlocked: true,
		whereAllowed: [WhereAllowed.CONTINENT],
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: FightConstants.REQUIRED_LEVEL
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandFriendlyFightPacketReq, context: PacketContext): Promise<void> {
		const opponent = await Players.getAskedPlayer(packet.askedPlayer, player);
		if (!opponent) {
			response.push(makePacket(CommandFriendlyFightErrorPacketRes, { error: FRIENDLY_FIGHT_ERRORS.OPPONENT_NOT_FOUND }));
			return;
		}
		const error = getOpponentError(player, opponent);
		if (error) {
			response.push(makePacket(CommandFriendlyFightErrorPacketRes, { error }));
			return;
		}

		const playerClass = ClassDataController.instance.getById(player.class);
		const opponentClass = ClassDataController.instance.getById(opponent.class);
		if (!playerClass || !opponentClass) {
			throw new Error("Class not found for friendly fight player or opponent");
		}

		const askingFighter = new PlayerFighter(player, playerClass, {
			withoutConsequences: true,
			levelCap: FightConstants.FRIENDLY_FIGHT_LEVEL_CAP
		});
		askingFighter.setFightRole(FightConstants.FIGHT_ROLES.ATTACKER);
		await askingFighter.loadStats();

		const incomingFighter = new AiPlayerFighter(opponent, opponentClass, {
			allowPotionConsumption: false,
			withoutConsequences: true,
			levelCap: FightConstants.FRIENDLY_FIGHT_LEVEL_CAP
		});
		incomingFighter.setFightRole(FightConstants.FIGHT_ROLES.DEFENDER);
		await incomingFighter.loadStats();

		const fightController = new FightController(
			{
				fighter1: askingFighter,
				fighter2: incomingFighter
			},
			{
				overtimeBehavior: FightOvertimeBehavior.END_FIGHT_DRAW,
				context,
				friendly: true,
				levelCap: FightConstants.FRIENDLY_FIGHT_LEVEL_CAP
			}
		);
		fightController.setEndCallback(friendlyFightEndCallback);
		await fightController.startFight(response);
	}
}
