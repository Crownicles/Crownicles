import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import {
	leaveCity, requireAlive
} from "../../../../core/testCommands/LeaveCity";
import { Maps } from "../../../../core/maps/Maps";
import { TravelTime } from "../../../../core/maps/TravelTime";
import { NumberChangeReason } from "../../../../../../Lib/src/constants/LogsConstants";
import { BigEventDataController } from "../../../../data/BigEvent";
import ReportCommand from "../../../player/ReportCommand";
import { makePacket } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandReportPacketReq } from "../../../../../../Lib/src/packets/commands/CommandReportPacket";

export const commandInfo: ITestCommand = {
	name: "forcereport",
	aliases: ["fr", "forcer"],
	commandFormat: "<id>",
	typeWaited: { id: TypeKey.INTEGER },
	description: "Fait arriver le joueur et joue tout de suite un grand événement précis, même s'il est en ville. Utilisez -1 pour un événement aléatoire. Voir /test listevents pour les IDs"
};

const RANDOM_EVENT_ID = -1;

/**
 * Minutes, longer than any trip
 */
const TIME_TO_ARRIVE = 5000;

/**
 * Force a report with a given event id
 */
const forceReportTestCommand: ExecuteTestCommandLike = async (player, args, response, context) => {
	const eventId = parseInt(args[0], 10);
	if (eventId !== RANDOM_EVENT_ID && !BigEventDataController.instance.getById(eventId)) {
		throw new Error(`Aucun grand événement n'a l'ID ${args[0]} !`);
	}
	requireAlive(player);
	if (Maps.isOnPveIsland(player)) {
		throw new Error("Vous êtes sur une île, où l'arrivée lance un combat et non un événement ! Utilisez travel pour revenir sur le continent.");
	}

	// The event kept for the next arrival would be played instead of the forced one
	player.nextEvent = null;
	await leaveCity(player);
	await TravelTime.timeTravel(player, TIME_TO_ARRIVE, NumberChangeReason.TEST);
	await player.save();
	await ReportCommand.execute(response, player, makePacket(CommandReportPacketReq, {}), context, null, eventId);
	return `Event ${eventId === RANDOM_EVENT_ID ? "aléatoire" : eventId} forcé !`;
};

commandInfo.execute = forceReportTestCommand;
