import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandSkyObservePacketReq, CommandSkyObservePacketRes, SkyObservationResult
} from "../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import Player from "../../core/database/game/models/Player";
import PetEntity, { PetEntities } from "../../core/database/game/models/PetEntity";
import { PlayerSpecialItems } from "../../core/database/game/models/PlayerSpecialItem";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import {
	SKY_EVENT_TYPES, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { LogsReadRequests } from "../../core/database/logs/LogsReadRequests";
import { SkyEvents } from "../../core/database/game/models/SkyEvent";
import { withLockedPlayerAndMissionsSafe } from "../../core/utils/withLockedPlayerAndMissionsSafe";
import {
	findEventToObserve, observeSkyEventUnderLock
} from "../../core/sky/SkyObservation";
import { getMoonPhase } from "../../core/sky/SkyAstronomy";
import { isNight } from "../../core/sky/SkyNights";
import { hoursToMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { SkyEventView } from "../../../../Lib/src/types/SkyEvent";

/**
 * Observe the running event of the sky the player has not seen yet, if any
 * @param petId - Pet locked along with the player
 */
async function observeSky(
	response: CrowniclesPacket[],
	player: Player,
	now: Date,
	petId: number | null = player.petId
): Promise<SkyObservationResult | undefined> {
	let currentPetId = petId;
	let observation: SkyObservationResult | undefined;
	await withLockedPlayerAndMissionsSafe(player, "observeSky", async lockedPlayer => {
		// Nothing is recorded with another pet than the locked one: it would lose its only chance of the night
		currentPetId = lockedPlayer.petId;
		if (currentPetId !== petId) {
			return;
		}

		// Chosen under the lock: a report may have moved the player, and an aurora is only seen from its zone
		const event = await findEventToObserve(lockedPlayer, now);
		if (!event) {
			return;
		}
		const pet = petId ? await PetEntities.getById(petId) : null;
		observation = await observeSkyEventUnderLock(lockedPlayer, response, event, pet);
		await lockedPlayer.save();
	}, petId ? [PetEntity.lockKey(petId)] : []);

	// The shelter gave the player another pet before the lock was taken: observe again with the lock of the new one
	return currentPetId === petId ? observation : await observeSky(response, player, now, currentPetId);
}

/**
 * The next rendezvous of the sky, told to a player who recently met the astronomer
 */
async function findNextRendezvous(player: Player, now: Date): Promise<SkyEventView | undefined> {
	const lastMeeting = await LogsReadRequests.getLastSmallEventDate(player.keycloakId, SmallEventConstants.ASTRONOMER_SMALL_EVENT);
	if (!lastMeeting || now.getTime() - lastMeeting.getTime() > hoursToMilliseconds(SkyConstants.ASTRONOMER_MEMORY_HOURS)) {
		return undefined;
	}
	const until = new Date(now.getTime() + hoursToMilliseconds(SkyConstants.AGENDA_HOURS));
	const upcoming = await SkyEvents.getBefore([SKY_EVENT_TYPES.RENDEZVOUS, SKY_EVENT_TYPES.GRAZER], now, until);
	return upcoming.find(event => event.startDate > now)?.toView();
}

export default class SkyObserveCommand {
	@commandRequires(CommandSkyObservePacketReq, {
		action: BLOCKABLE_ACTIONS.SIMPLE_GESTURES,

		// The telescope is used at the end of a trip or in a city, where a choice is always pending
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandSkyObservePacketReq): Promise<void> {
		const now = new Date();
		const hasTelescope = await PlayerSpecialItems.has(player.id, SPECIAL_ITEMS.TELESCOPE);
		const observation = hasTelescope ? await observeSky(response, player, now) : undefined;
		const nextRendezvous = hasTelescope ? await findNextRendezvous(player, now) : undefined;
		response.push(makePacket(CommandSkyObservePacketRes, {
			hasTelescope,
			...observation ? { observation } : {},
			moonPhase: getMoonPhase(now),
			isNight: isNight(now),
			...nextRendezvous ? { nextRendezvous } : {}
		}));
	}
}
