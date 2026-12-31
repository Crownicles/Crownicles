import { botConfig } from "../../bootstrap";
import {
	CommandTestAiAcceptPacketRes,
	CommandTestAiErrorPacketRes,
	CommandTestAiPacketReq,
	CommandTestAiRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandTestAiPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Player, Players
} from "../../core/database/game/models/Player";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorTestAi } from "../../../../Lib/src/packets/interaction/ReactionCollectorTestAi";
import { TestAiConstants } from "../../../../Lib/src/constants/TestAiConstants";
import {
	suggestTestCommands, TestCommandsAssistantError, TestCommandsSuggestion
} from "../../core/testCommands/TestCommandsAssistant";
import { executeTestCommands } from "../../core/testCommands/TestCommandRunner";
import { Maps } from "../../core/maps/Maps";

/**
 * Players waiting for a suggestion: each request is paid, so a player has one at a time
 */
const waitingPlayers = new Set<string>();

/**
 * Suggestion for the request of the player, or null once the reason of the failure is told
 */
async function getSuggestion(response: CrowniclesPacket[], player: Player, { request }: CommandTestAiPacketReq): Promise<TestCommandsSuggestion | null> {
	waitingPlayers.add(player.keycloakId);
	try {
		return await suggestTestCommands({
			text: request, level: player.level, isTravelling: Maps.isTravelling(player)
		});
	}
	catch (error) {
		if (!(error instanceof TestCommandsAssistantError)) {
			throw error;
		}
		response.push(makePacket(CommandTestAiErrorPacketRes, {
			error: error.reason, details: error.details
		}));
		return null;
	}
	finally {
		waitingPlayers.delete(player.keycloakId);
	}
}

/**
 * Execute the confirmed commands. The player is read again: the confirmation may come long after the request
 */
function buildEndCallback(keycloakId: string, commands: string[]): EndCallback {
	return async (collector, response): Promise<void> => {
		const player = collector.getFirstReaction()?.reaction.type === ReactionCollectorAcceptReaction.name
			? await Players.getByKeycloakId(keycloakId)
			: null;
		if (!player) {
			response.push(makePacket(CommandTestAiRefusePacketRes, {}));
			return;
		}
		response.push(makePacket(CommandTestAiAcceptPacketRes, { commandsCount: commands.length }));
		await executeTestCommands(commands, player, response, collector.context);
	};
}

export default class TestAiCommand {
	// Same requirements as the test command, whose commands it runs
	@commandRequires(CommandTestAiPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandTestAiPacketReq, context: PacketContext): Promise<void> {
		if (!botConfig.TEST_MODE) {
			return;
		}
		if (waitingPlayers.has(player.keycloakId)) {
			response.push(makePacket(CommandTestAiErrorPacketRes, {
				error: TestAiConstants.ERRORS.ALREADY_RUNNING, details: ""
			}));
			return;
		}

		const suggestion = await getSuggestion(response, player, packet);
		if (!suggestion) {
			return;
		}
		response.push(new ReactionCollectorInstance(
			new ReactionCollectorTestAi(suggestion),
			context,
			{ allowedPlayerKeycloakIds: [player.keycloakId] },
			buildEndCallback(player.keycloakId, suggestion.commands)
		).build());
	}
}
