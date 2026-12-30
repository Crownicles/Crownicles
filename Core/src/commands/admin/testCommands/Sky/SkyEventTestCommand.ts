import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { SkyEvents } from "../../../../core/database/game/models/SkyEvent";
import {
	AURORA_BANDS, ECLIPSE_BODIES, ECLIPSE_KINDS, SKY_EVENT_TYPES, SKY_SOURCES, SkyConstants, SkyEventType
} from "../../../../../../Lib/src/constants/SkyConstants";
import { SkyEventPayloads } from "../../../../../../Lib/src/types/SkyEvent";
import { MapLinkDataController } from "../../../../data/MapLink";
import { hoursToMilliseconds } from "../../../../../../Lib/src/utils/TimeUtils";
import { asHours } from "../../../../../../Lib/src/types/TimeTypes";

export const commandInfo: ITestCommand = {
	name: "skyevent",
	commandFormat: "<type>",
	typeWaited: { type: TypeKey.STRING },
	description: "Crée un événement du ciel qui commence maintenant : dayObject, rendezvous, grazer, fireball (sur votre route), fullMoon, eclipse, aurora ou auroraForecast"
};

const TEST_DURATION_HOURS = asHours(1);

const TEST_AURORA_KP = 8;

function testPayload<Type extends SkyEventType>(type: Type, mapLinkId: number): SkyEventPayloads[Type] {
	const now = Date.now();
	const asteroid = {
		name: "Testorum", distanceLunar: type === SKY_EVENT_TYPES.GRAZER ? 0.5 : 4.2, diameterMeters: 30, hazardous: false, closeApproach: now
	};
	const road = MapLinkDataController.instance.getById(mapLinkId) ?? MapLinkDataController.instance.getLinksOfMainContinent()[0];
	const payloads: { [Key in SkyEventType]: SkyEventPayloads[Key] } = {
		[SKY_EVENT_TYPES.DAY_OBJECT]: { asteroid },
		[SKY_EVENT_TYPES.RENDEZVOUS]: { asteroid },
		[SKY_EVENT_TYPES.GRAZER]: { asteroid },
		[SKY_EVENT_TYPES.FIREBALL]: {
			startMapId: road.startMap, endMapId: road.endMap, impactEnergy: 1.5
		},
		[SKY_EVENT_TYPES.FULL_MOON]: { peak: now },
		[SKY_EVENT_TYPES.ECLIPSE]: {
			body: ECLIPSE_BODIES.SUN, kind: ECLIPSE_KINDS.TOTAL, peak: now
		},
		[SKY_EVENT_TYPES.AURORA]: {
			kp: TEST_AURORA_KP, band: AURORA_BANDS.CONTINENT
		},
		[SKY_EVENT_TYPES.AURORA_FORECAST]: { kp: SkyConstants.AURORA.MIN_KP }
	};
	return payloads[type];
}

const skyEventTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const type = Object.values(SKY_EVENT_TYPES).find(value => value.toLowerCase() === args[0].toLowerCase());
	if (!type) {
		throw new Error(`Type inconnu. Types possibles : ${Object.values(SKY_EVENT_TYPES).join(", ")}`);
	}
	const now = new Date();
	await SkyEvents.planIfAbsent({
		type,
		externalId: `test-${now.getTime()}`,
		startDate: now,
		endDate: new Date(now.getTime() + hoursToMilliseconds(TEST_DURATION_HOURS)),
		payload: testPayload(type, player.mapLinkId),
		source: SKY_SOURCES.FALLBACK
	});
	return `Événement du ciel \`${type}\` créé pour une heure !`;
};

commandInfo.execute = skyEventTestCommand;
