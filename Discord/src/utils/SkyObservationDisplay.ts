import i18n from "../translations/i18n";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandSkyObservePacketRes, SkyObservationResult
} from "../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesEmbed } from "../messages/CrowniclesEmbed";
import { Language } from "../../../Lib/src/Language";
import {
	ECLIPSE_BODIES, SKY_EVENT_TYPES
} from "../../../Lib/src/constants/SkyConstants";
import {
	SkyEventDetails, SkyEventView
} from "../../../Lib/src/types/SkyEvent";
import { MessagesUtils } from "./MessagesUtils";
import { StringUtils } from "./StringUtils";
import { SkyDisplayUtils } from "./SkyDisplayUtils";
import { DisplayUtils } from "./DisplayUtils";

/**
 * Each body is only seen when it is up, the Sun by day and the Moon by night. Eclipses being the same for the whole
 * world, the other ones are followed through the figures of the astronomer
 */
function describeEclipse(eclipse: Extract<SkyEventDetails, { type: typeof SKY_EVENT_TYPES.ECLIPSE }>, isNight: boolean, lng: Language): string {
	const isHidden = (eclipse.body === ECLIPSE_BODIES.SUN) === isNight;
	return i18n.t("commands:sky.eclipse", {
		lng, context: isHidden ? `${eclipse.body}_${isNight ? "night" : "day"}` : SkyDisplayUtils.getEclipseContext(eclipse)
	});
}

/**
 * What the player sees of the observed event
 */
function describeObservation(observation: SkyObservationResult, isNight: boolean, lng: Language): string {
	const details = observation.event.details;
	switch (details.type) {
		case SKY_EVENT_TYPES.RENDEZVOUS:
		case SKY_EVENT_TYPES.GRAZER: {
			const line = i18n.t(`commands:sky.${details.type}`, {
				lng, ...SkyDisplayUtils.getAsteroidParams(details.asteroid, lng)
			});
			return details.asteroid.hazardous ? line + i18n.t("commands:sky.hazardous", { lng }) : line;
		}
		case SKY_EVENT_TYPES.ECLIPSE:
			return describeEclipse(details, isNight, lng);
		default:
			return i18n.t(`commands:sky.${details.type}`, { lng });
	}
}

function describeAuroraPet(observation: SkyObservationResult, lng: Language): string | null {
	if (!observation.auroraPet) {
		return null;
	}
	const {
		pet, becameIridescent
	} = observation.auroraPet;
	const name = DisplayUtils.getPetNicknameOrTypeName(pet.petNickname ?? null, pet.petTypeId, pet.petSex, lng);
	const petDisplay = `${DisplayUtils.getPetIcon(pet.petTypeId, pet.petSex)} **${name}**`;
	if (observation.auroraPet.away) {
		return i18n.t("commands:sky.auroraPet_away", {
			lng, pet: petDisplay
		});
	}
	if (becameIridescent) {
		return i18n.t("commands:sky.auroraPet_new", {
			lng, pet: petDisplay, context: pet.petSex
		});
	}
	return i18n.t(`commands:sky.${pet.iridescent ? "auroraPet_already" : "auroraPet_none"}`, {
		lng, pet: petDisplay
	});
}

function describeWholeObservation(observation: SkyObservationResult, isNight: boolean, lng: Language): string {
	return StringUtils.joinParagraphs([
		describeObservation(observation, isNight, lng),
		describeAuroraPet(observation, lng),
		i18n.t("commands:sky.reward", {
			lng, money: observation.reward.money, experience: observation.reward.experience
		}),
		observation.questReward && SkyDisplayUtils.formatQuestReward(observation.questReward, lng)
	]);
}

/**
 * A true sentence about the sky when nothing new is in it
 */
function describeQuietSky(packet: CommandSkyObservePacketRes, lng: Language): string {
	return i18n.t("commands:sky.idle", {
		lng,
		moon: i18n.t(`commands:sky.moonPhases.${packet.moonPhase}`, { lng }),
		daytime: i18n.t(`commands:sky.${packet.isNight ? "night" : "day"}`, { lng })
	});
}

function describeSky(packet: CommandSkyObservePacketRes, lng: Language): string {
	if (!packet.hasTelescope) {
		return i18n.t("commands:sky.noTelescope", { lng });
	}
	return StringUtils.joinParagraphs([
		packet.observation ? describeWholeObservation(packet.observation, packet.isNight, lng) : describeQuietSky(packet, lng),
		packet.nextRendezvous && describeNextRendezvous(packet.nextRendezvous, lng)
	]);
}

function describeNextRendezvous(event: SkyEventView, lng: Language): string | null {
	const details = event.details;
	if (details.type !== SKY_EVENT_TYPES.RENDEZVOUS && details.type !== SKY_EVENT_TYPES.GRAZER) {
		return null;
	}
	return i18n.t("commands:sky.nextRendezvous", {
		lng,
		name: details.asteroid.name,
		time: SkyDisplayUtils.getTime(SkyDisplayUtils.getKeyMoment(event)),
		end: SkyDisplayUtils.getEnd(event)
	});
}

export async function handleSkyObservation(context: PacketContext, packet: CommandSkyObservePacketRes): Promise<void> {
	const discord = context.discord;
	const interaction = discord && DiscordCache.getInteraction(discord.interaction);
	if (!discord || !interaction) {
		return;
	}
	const lng = discord.language;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:sky.title", {
			lng, pseudo: interaction.user.displayName
		}), interaction.user)
		.setDescription(describeSky(packet, lng));
	await MessagesUtils.editClickOrCommandReply(context, { embeds: [embed] });
}
