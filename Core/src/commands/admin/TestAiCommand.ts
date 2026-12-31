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
import {
	executeTestCommands, TestCommandOutcome
} from "../../core/testCommands/TestCommandRunner";
import { Maps } from "../../core/maps/Maps";
import { PacketUtils } from "../../core/utils/PacketUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

/**
 * Players waiting for a suggestion: each request is paid, so a player has one at a time
 */
const waitingPlayers = new Set<string>();

/**
 * Request of a player, followed until its commands succeed
 */
type FollowedRequest = {
	text: string;
	outcomes: TestCommandOutcome[];

	/** Fixes already suggested for this request */
	fixes: number;
	context: PacketContext;
};

function isFix(request: FollowedRequest): boolean {
	return request.fixes > 0;
}

function buildErrorPacket(request: FollowedRequest, {
	reason, details
}: TestCommandsAssistantError): CommandTestAiErrorPacketRes {
	const {
		NO_COMMAND, NO_FIX
	} = TestAiConstants.ERRORS;
	return makePacket(CommandTestAiErrorPacketRes, {
		error: isFix(request) && reason === NO_COMMAND ? NO_FIX : reason, details, isFix: isFix(request)
	});
}

/**
 * Suggestion for the request of the player, or null once the reason of the failure is told
 */
async function getSuggestion(response: CrowniclesPacket[], player: Player, request: FollowedRequest): Promise<TestCommandsSuggestion | null> {
	waitingPlayers.add(player.keycloakId);
	try {
		return await suggestTestCommands({
			text: request.text, outcomes: request.outcomes, level: player.level, isTravelling: Maps.isTravelling(player)
		});
	}
	catch (error) {
		if (!(error instanceof TestCommandsAssistantError)) {
			throw error;
		}
		response.push(buildErrorPacket(request, error));
		return null;
	}
	finally {
		waitingPlayers.delete(player.keycloakId);
	}
}

/**
 * Ask Claude for commands and let the player confirm them
 */
async function suggest(response: CrowniclesPacket[], player: Player, request: FollowedRequest): Promise<void> {
	const suggestion = await getSuggestion(response, player, request);
	if (!suggestion) {
		return;
	}
	response.push(new ReactionCollectorInstance(
		new ReactionCollectorTestAi({
			...suggestion, isFix: isFix(request)
		}),
		request.context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],

			// A fix is a new message: the first confirmation stays readable above the results
			mainPacket: !isFix(request)
		},
		buildEndCallback(player.keycloakId, request, suggestion.commands)
	).build());
}

/**
 * Suggest a fix when a command failed, in messages of its own: the results are displayed without waiting for Claude
 */
async function suggestFix(player: Player, request: FollowedRequest): Promise<void> {
	const response: CrowniclesPacket[] = [];
	await suggest(response, player, request);
	PacketUtils.sendPackets(request.context, response);
}

function canBeFixed(player: Player, request: FollowedRequest, lastOutcomes: TestCommandOutcome[]): boolean {
	return lastOutcomes.some(outcome => outcome.error !== undefined)
		&& request.fixes < TestAiConstants.MAX_FIXES
		&& !waitingPlayers.has(player.keycloakId);
}

/**
 * Execute the confirmed commands. The player is read again: the confirmation may come long after the request
 */
function buildEndCallback(keycloakId: string, request: FollowedRequest, commands: string[]): EndCallback {
	return async (collector, response): Promise<void> => {
		const player = collector.getFirstReaction()?.reaction.type === ReactionCollectorAcceptReaction.name
			? await Players.getByKeycloakId(keycloakId)
			: null;
		if (!player) {
			response.push(makePacket(CommandTestAiRefusePacketRes, {}));
			return;
		}
		response.push(makePacket(CommandTestAiAcceptPacketRes, { commandsCount: commands.length }));
		const outcomes = await executeTestCommands(commands, player, response, request.context);
		if (canBeFixed(player, request, outcomes)) {
			suggestFix(player, {
				...request, outcomes: [...request.outcomes, ...outcomes], fixes: request.fixes + 1
			}).catch((error: unknown) => CrowniclesLogger.errorWithObj("Could not suggest a fix for the failed test commands", error));
		}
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
				error: TestAiConstants.ERRORS.ALREADY_RUNNING, details: "", isFix: false
			}));
			return;
		}
		await suggest(response, player, {
			text: packet.request, outcomes: [], fixes: 0, context
		});
	}
}
