import { botConfig } from "../../bootstrap";
import {
	CommandTestAiAcceptPacketRes,
	CommandTestAiErrorPacketRes,
	CommandTestAiOpusPacketRes,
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
import {
	ReactionCollectorTestAi, ReactionCollectorTestAiAskOpusReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorTestAi";
import {
	TestAiConstants, TestAiOrigin
} from "../../../../Lib/src/constants/TestAiConstants";
import { AssistedPlayer } from "../../core/testCommands/ai/AssistantPrompt";
import {
	suggestTestCommands, TestCommandsAssistantError, TestCommandsSuggestion
} from "../../core/testCommands/ai/TestCommandsAssistant";
import {
	executeTestCommands, TestCommandOutcome
} from "../../core/testCommands/TestCommandRunner";
import { Homes } from "../../core/database/game/models/Home";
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
	origin: TestAiOrigin;
	outcomes: TestCommandOutcome[];
	rejectedCommands: string[];

	/** Fixes already suggested for this request */
	fixes: number;
	context: PacketContext;
};

function buildErrorPacket(request: FollowedRequest, {
	reason, details
}: TestCommandsAssistantError): CommandTestAiErrorPacketRes {
	const {
		NO_COMMAND, NO_FIX
	} = TestAiConstants.ERRORS;
	return makePacket(CommandTestAiErrorPacketRes, {
		error: request.outcomes.length > 0 && reason === NO_COMMAND ? NO_FIX : reason, details, origin: request.origin
	});
}

async function getAssistedPlayer(player: Player): Promise<AssistedPlayer> {
	const home = await Homes.getOfPlayer(player.id);
	return {
		level: player.level,
		isTravelling: Maps.isTravelling(player),
		isInCity: player.insideCity,
		isDead: player.isDead(),
		hasPet: Boolean(player.petId),
		hasGuild: Boolean(player.guildId),
		homeLevel: home?.level ?? null
	};
}

/**
 * Suggestion for the request of the player, or null once the reason of the failure is told
 */
async function getSuggestion(response: CrowniclesPacket[], player: Player, request: FollowedRequest): Promise<TestCommandsSuggestion | null> {
	waitingPlayers.add(player.keycloakId);
	try {
		return await suggestTestCommands({
			keycloakId: player.keycloakId,
			text: request.text,
			outcomes: request.outcomes,
			rejectedCommands: request.rejectedCommands,
			player: await getAssistedPlayer(player)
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
			...suggestion, origin: request.origin
		}),
		request.context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],

			// What follows the first suggestion is a new message, which leaves it readable
			mainPacket: request.origin === TestAiConstants.ORIGINS.REQUEST
		},
		buildEndCallback(player.keycloakId, request, suggestion.commands)
	).build());
}

/**
 * Make another suggestion in messages of its own: what is already known is displayed without waiting for Claude
 */
function suggestLater(player: Player, request: FollowedRequest): void {
	const response: CrowniclesPacket[] = [];
	suggest(response, player, request)
		.then(() => PacketUtils.sendPackets(request.context, response))
		.catch((error: unknown) => CrowniclesLogger.errorWithObj("Could not suggest other test commands", error));
}

function canBeFixed(player: Player, request: FollowedRequest, lastOutcomes: TestCommandOutcome[]): boolean {
	return lastOutcomes.some(outcome => outcome.error !== undefined)
		&& request.fixes < TestAiConstants.MAX_FIXES
		&& !waitingPlayers.has(player.keycloakId);
}

/**
 * Execute the confirmed commands, and suggest a fix when some of them fail
 */
async function executeSuggestion(response: CrowniclesPacket[], player: Player, request: FollowedRequest, commands: string[]): Promise<void> {
	const commandsResponse: CrowniclesPacket[] = [];
	const outcomes = await executeTestCommands(commands, {
		player, response: commandsResponse, context: request.context
	});

	// The results come first, in a single message, then what the commands opened (a fight, an item to accept...)
	response.push(makePacket(CommandTestAiAcceptPacketRes, {
		results: outcomes.map(({
			command, message, error
		}) => ({
			command, message: error?.message ?? message, isError: error !== undefined
		}))
	}), ...commandsResponse);
	if (canBeFixed(player, request, outcomes)) {
		suggestLater(player, {
			...request,
			origin: TestAiConstants.ORIGINS.FIX,
			outcomes: [...request.outcomes, ...outcomes],
			rejectedCommands: [],
			fixes: request.fixes + 1
		});
	}
}

/**
 * Follow the choice of the player. They are read again: the choice may come long after the request
 */
function buildEndCallback(keycloakId: string, request: FollowedRequest, commands: string[]): EndCallback {
	return async (collector, response): Promise<void> => {
		const choice = collector.getFirstReaction()?.reaction.type;
		const player = await Players.getByKeycloakId(keycloakId);
		if (player && choice === ReactionCollectorAcceptReaction.name) {
			await executeSuggestion(response, player, request, commands);
			return;
		}
		if (player && choice === ReactionCollectorTestAiAskOpusReaction.name) {
			response.push(makePacket(CommandTestAiOpusPacketRes, {}));
			suggestLater(player, {
				...request, origin: TestAiConstants.ORIGINS.OPUS, rejectedCommands: commands
			});
			return;
		}
		response.push(makePacket(CommandTestAiRefusePacketRes, {}));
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
				error: TestAiConstants.ERRORS.ALREADY_RUNNING, details: "", origin: TestAiConstants.ORIGINS.REQUEST
			}));
			return;
		}
		await suggest(response, player, {
			text: packet.request, origin: TestAiConstants.ORIGINS.REQUEST, outcomes: [], rejectedCommands: [], fixes: 0, context
		});
	}
}
