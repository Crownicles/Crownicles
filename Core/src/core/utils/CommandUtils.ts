import Player, { Players } from "../database/game/models/Player";
import {
	CrowniclesPacket, makePacket, PacketContext, PacketLike
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { AlterationRequirement } from "../alterations/AlterationBlocking";
import { refuseIfBlocked } from "../alterations/AlterationRefusal";
import { BlockableAction } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { RightGroup } from "../../../../Lib/src/types/RightGroup";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { RequirementLevelPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementLevelPacket";
import { GuildRole } from "../../../../Lib/src/types/GuildRole";
import { Guilds } from "../database/game/models/Guild";
import { RequirementGuildNeededPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementGuildNeededPacket";
import { RequirementGuildRolePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementGuildRolePacket";
import { RequirementRightPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementRightPacket";
import { BlockingUtils } from "./BlockingUtils";
import { crowniclesInstance } from "../../app";
import { ErrorBannedPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { MapCache } from "../maps/MapCache";
import { RequirementWherePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementWherePacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { AsyncLock } from "../../../../Lib/src/locks/AsyncLock";

type Requirements = {

	// What the command does: the activities and the affections refusing this action refuse the command (#5194)
	action: BlockableAction;

	// The states (not started, dead) refusing the command, whatever it does
	disallowedEffects?: Effect[];
	level?: number;
	rightGroup?: RightGroup;
	guildNeeded?: boolean;
	guildRoleNeeded?: GuildRole;
	notBlocked: boolean;
	whereAllowed: WhereAllowed[];
};

type RequirementsWithoutBlocked = Omit<Requirements, "notBlocked">;

type RequirementCheck = () => boolean | Promise<boolean>;

/**
 * Check that the player reached the level required by the command
 * @param player
 * @param response
 * @param requiredLevel
 */
function verifyLevelRequirement(player: Player, response: CrowniclesPacket[], requiredLevel?: number): boolean {
	if (requiredLevel && player.level < requiredLevel) {
		response.push(makePacket(RequirementLevelPacket, {
			requiredLevel
		}));
		return false;
	}
	return true;
}

/**
 * Check that the user belongs to the right group required by the command
 * @param context
 * @param response
 * @param rightGroup
 */
function verifyRightGroupRequirement(context: PacketContext, response: CrowniclesPacket[], rightGroup?: RightGroup): boolean {
	if (rightGroup && (!context.rightGroups || !context.rightGroups.includes(rightGroup))) {
		response.push(makePacket(RequirementRightPacket, {}));
		return false;
	}
	return true;
}

/**
 * Check that the player is at a location where the command is allowed
 * @param player
 * @param response
 * @param whereAllowed
 */
function verifyWhereRequirement(player: Player, response: CrowniclesPacket[], whereAllowed: WhereAllowed[]): boolean {
	return CommandUtils.verifyWhereAllowed(player.mapLinkId, response, whereAllowed);
}

/**
 * Check the guild membership and role required by the command, if any
 * @param player
 * @param response
 * @param requirements
 */
async function verifyGuildRequirement(player: Player, response: CrowniclesPacket[], requirements: RequirementsWithoutBlocked): Promise<boolean> {
	if (!requirements.guildNeeded && !requirements.guildRoleNeeded) {
		return true;
	}
	return await CommandUtils.verifyGuildRequirements(player, response, requirements.guildRoleNeeded ?? GuildRole.MEMBER);
}

/**
 * Run every requirement check of a command in order, stopping at the first failure
 * @param player
 * @param context
 * @param response
 * @param requirements
 */
async function runRequirementChecks(
	player: Player,
	context: PacketContext,
	response: CrowniclesPacket[],
	requirements: RequirementsWithoutBlocked
): Promise<boolean> {
	const checks: RequirementCheck[] = [
		CommandUtils.checkEffects.bind(CommandUtils, player, response, {
			action: requirements.action,
			disallowedEffects: requirements.disallowedEffects
		}),
		verifyLevelRequirement.bind(undefined, player, response, requirements.level),
		verifyRightGroupRequirement.bind(undefined, context, response, requirements.rightGroup),
		verifyWhereRequirement.bind(undefined, player, response, requirements.whereAllowed),
		verifyGuildRequirement.bind(undefined, player, response, requirements)
	];
	for (const check of checks) {
		if (!await check()) {
			return false;
		}
	}
	return true;
}

export abstract class CommandUtils {
	/**
	 * The states refusing a command, whatever it does. The activities and the affections refuse by the action of the
	 * command instead (BLOCKABLE_ACTIONS)
	 */
	static readonly DISALLOWED_EFFECTS = {
		DEAD: [Effect.DEAD],
		NOT_STARTED: [Effect.NOT_STARTED],
		NOT_STARTED_OR_DEAD: [Effect.NOT_STARTED, Effect.DEAD]
	};

	static readonly WHERE = {
		EVERYWHERE: Object.values(WhereAllowed) as WhereAllowed[],
		ALL_PVE_AND_BOAT: [
			WhereAllowed.PVE_BOAT_ENTRY,
			WhereAllowed.PVE_ISLAND,
			WhereAllowed.PVE_BOAT_EXIT
		]
	};

	/**
	 * Check that no state, activity nor affection of the player refuses the command, telling why otherwise
	 * @param player
	 * @param response
	 * @param requirement
	 */
	static async checkEffects(player: Player, response: CrowniclesPacket[], requirement: AlterationRequirement): Promise<boolean> {
		return !await refuseIfBlocked(player, requirement, response);
	}

	/**
	 * Verify if the player is in a guild and has the required role
	 * @param player
	 * @param response
	 * @param guildRoleNeeded
	 */
	static async verifyGuildRequirements(player: Player, response: CrowniclesPacket[], guildRoleNeeded: GuildRole): Promise<boolean> {
		let guild;
		try {
			guild = await Guilds.getById(player.guildId);
		}
		catch {
			guild = null;
		}

		if (!guild) {
			response.push(makePacket(RequirementGuildNeededPacket, {}));
			return false;
		}

		let playerRole = GuildRole.MEMBER;
		if (player.id === guild.getElderId()) {
			playerRole = GuildRole.ELDER;
		}
		if (player.id === guild.getChiefId()) {
			playerRole = GuildRole.CHIEF;
		}

		if (guildRoleNeeded && playerRole < guildRoleNeeded) {
			response.push(makePacket(RequirementGuildRolePacket, {
				roleNeeded: guildRoleNeeded
			}));
			return false;
		}

		return true;
	}

	/**
	 * Verify if the player can execute a command based on the given requirements
	 * @param player
	 * @param context
	 * @param response
	 * @param requirements
	 */
	static async verifyCommandRequirements(player: Player, context: PacketContext, response: CrowniclesPacket[], requirements: RequirementsWithoutBlocked): Promise<boolean> {
		return await runRequirementChecks(player, context, response, requirements);
	}

	/**
	 * Verify if the command is allowed at the given location
	 */
	static verifyWhereAllowed(mapLinkId: number, response: CrowniclesPacket[], whereAllowed: WhereAllowed[]): boolean {
		if (!mapLinkId || whereAllowed === CommandUtils.WHERE.EVERYWHERE) {
			return true;
		}

		let allowed = false;

		for (const allowedLocation of whereAllowed) {
			switch (allowedLocation) {
				case WhereAllowed.CONTINENT:
					allowed = allowed || MapCache.continentMapLinks.includes(mapLinkId);
					break;
				case WhereAllowed.PVE_BOAT_ENTRY:
					allowed = allowed || MapCache.boatEntryMapLinks.includes(mapLinkId);
					break;
				case WhereAllowed.PVE_ISLAND:
					allowed = allowed || MapCache.pveIslandMapLinks.includes(mapLinkId);
					break;
				case WhereAllowed.PVE_BOAT_EXIT:
					allowed = allowed || MapCache.boatExitMapLinks.includes(mapLinkId);
					break;
				default:
					break;
			}
		}

		if (!allowed) {
			response.push(makePacket(RequirementWherePacket, {}));
		}

		return allowed;
	}

	/**
	 * Check the not started effect requirement when the player does not exist yet
	 * @param requirements
	 * @param response
	 */
	static verifyNotStartedWithoutPlayerInstance(requirements: Requirements, response: CrowniclesPacket[]): boolean {
		if (requirements.disallowedEffects?.includes(Effect.NOT_STARTED)) {
			response.push(makePacket(RequirementEffectPacket, {
				currentEffectId: Effect.NOT_STARTED.id,
				remainingTime: 0
			}));
			return false;
		}

		return true;
	}
}

/*
 * Using any for the callback type to allow methods with fewer parameters than the decorator passes
 * The decorator always passes all arguments, but the method may declare fewer parameters (JavaScript ignores extra args)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WithPlayerPacketListenerCallbackServer = (...args: any[]) => void | Promise<void>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WithoutPlayerPacketListenerCallbackServer = (...args: any[]) => void | Promise<void>;

type PlayerCommandLock = {
	lock: AsyncLock;
	pending: number;
};

const pendingPlayerCommands = new Map<string, PlayerCommandLock>();

async function runPlayerCommand(keycloakId: string, body: () => Promise<void>): Promise<void> {
	const entry = pendingPlayerCommands.get(keycloakId) ?? {
		lock: new AsyncLock(), pending: 0
	};
	entry.pending++;
	pendingPlayerCommands.set(keycloakId, entry);
	const release = await entry.lock.acquire();
	try {
		await body();
	}
	finally {
		release();
		entry.pending--;
		if (entry.pending === 0) {
			pendingPlayerCommands.delete(keycloakId);
		}
	}
}

/**
 * Core command decorator to register a command handler with its requirements
 * @param packet
 * @param requirements
 */
export const commandRequires = <T extends CrowniclesPacket>(packet: PacketLike<T>, requirements: Requirements) =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Decorator needs flexible signature to accept methods with varying parameter counts
	(target: unknown, prop: string, descriptor: TypedPropertyDescriptor<any>): void => {
		const originalMethod = descriptor.value as WithPlayerPacketListenerCallbackServer;
		crowniclesInstance!.packetListener.addPacketListener<T>(packet, async (response: CrowniclesPacket[], context: PacketContext, packet: T): Promise<void> => {
			const keycloakId = context.keycloakId;
			if (!keycloakId) {
				return;
			}
			await runPlayerCommand(keycloakId, async (): Promise<void> => {
				let player = await Players.getByKeycloakId(keycloakId);

				// If the player is not registered, verify if the command is allowed to be executed and register the player if it is
				if (!player) {
					if (!CommandUtils.verifyNotStartedWithoutPlayerInstance(requirements, response)) {
						return;
					}

					player = await Players.getOrRegister(keycloakId);
				}

				if (player.banned) {
					response.push(makePacket(ErrorBannedPacket, {}));
					return;
				}
				if (player.insideCity) {
					await player.markActive();
				}

				// Warning: order of the checks is important, as appendBlockedPacket can add a packet to the response
				if (requirements.notBlocked && player.keycloakId && BlockingUtils.appendBlockedPacket(player.keycloakId, response)) {
					return;
				}

				if (!await CommandUtils.verifyCommandRequirements(player, context, response, requirements)) {
					return;
				}
				await originalMethod(response, player, packet, context);
			});
		});
		CrowniclesLogger.info(`[${packet.name}] Registered packet handler (function '${prop}' in class '${(target as { constructor: { name: string } }).constructor.name}')`);
	};

export const adminCommand = <T extends CrowniclesPacket>(packet: PacketLike<T>, verifyRightGroups: (context: PacketContext, packet: T) => boolean) =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Decorator needs flexible signature to accept methods with varying parameter counts
	(target: unknown, prop: string, descriptor: TypedPropertyDescriptor<any>): void => {
		const originalMethod = descriptor.value as WithoutPlayerPacketListenerCallbackServer;
		crowniclesInstance!.packetListener.addPacketListener<T>(packet, async (response: CrowniclesPacket[], context: PacketContext, packet: T): Promise<void> => {
			if (!verifyRightGroups(context, packet)) {
				response.push(makePacket(RequirementRightPacket, {}));
				return;
			}

			await originalMethod(response, packet, context);
		});
		CrowniclesLogger.info(`[${packet.name}] Registered admin packet handler (function '${prop}' in class '${(target as { constructor: { name: string } }).constructor.name}')`);
	};
