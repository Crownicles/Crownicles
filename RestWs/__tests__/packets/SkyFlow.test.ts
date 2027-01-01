import {describe, expect, it, vi} from "vitest";
import {CrowniclesPacket, makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {CommandSkyObservePacketReq, CommandSkyObservePacketRes} from "../../../Lib/src/packets/commands/CommandSkyObservePacket";
import {SmallEventSpacePacket} from "../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import {SmallEventAltarContributedPacket} from "../../../Lib/src/packets/smallEvents/SmallEventAltarPacket";
import {SmallEventInteractOtherPlayersAcceptToGivePoorPacket} from "../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import {ASTEROID_SIZES, SKY_EVENT_TYPES} from "../../../Lib/src/constants/SkyConstants";
import {SkyAsteroid, SkyEventDetails, SkyEventView} from "../../../Lib/src/types/SkyEvent";
import {SkyObserveReq} from "../../../WsPackets/src/fromClient/SkyObserveReq";
import {makeFromClientPacket} from "../../../WsPackets/src/MakePackets";
import {skyAsteroid, skyEventView} from "../../src/packets/fromServer/SkyDisplay";
import {getServerTranslator} from "../../src/packets/fromServer/FromServerTranslator";
import {translateSmallEventResult} from "../../src/packets/fromServer/translators/SmallEventResultServerTranslator";
import SkyServerTranslator from "../../src/packets/fromServer/translators/SkyServerTranslator";
import SkyClientTranslator from "../../src/packets/fromClient/translators/SkyClientTranslator";
import "../../src/packets/fromServer/translators/SmallEventChoiceResultServerTranslator";

vi.mock("../../src/packets/fromServer/PlayerDisplay", () => ({resolvePlayerName: vi.fn(async () => null)}));

const CONTEXT = {keycloakId: "player"} as PacketContext;
const ASTEROID: SkyAsteroid = {name: "Caillou", distanceLunar: 0.4, diameterMeters: 12, hazardous: false, closeApproach: 1_000};
const WIRE_ASTEROID = {name: "Caillou", distanceLunar: 0.4, size: "house", hazardous: false, closeApproach: 1_000};

function event(details: SkyEventDetails): SkyEventView {
	return {startDate: 500, endDate: 1_500, details};
}

function received(packet: object): unknown {
	return JSON.parse(JSON.stringify(packet));
}

async function choiceResult(packet: CrowniclesPacket): Promise<unknown> {
	return received(await getServerTranslator(packet.constructor.name)!.translatorFunc(CONTEXT, packet));
}

describe("the sky over the WebSocket protocol", () => {
	it("asks Core to look at the sky", async () => {
		expect(await SkyClientTranslator.observe(CONTEXT, makeFromClientPacket(SkyObserveReq, {}))).toBeInstanceOf(CommandSkyObservePacketReq);
	});

	it.each(ASTEROID_SIZES.slice(0, -1).map((size, index) => [size.maxDiameterMeters, size.id, ASTEROID_SIZES[index + 1].id]))("compares an asteroid just under %i meters to a %s, and one that large to a %s", (limit, under, from) => {
		expect(skyAsteroid({...ASTEROID, diameterMeters: Number(limit) - 0.1}).size).toBe(under);
		expect(skyAsteroid({...ASTEROID, diameterMeters: Number(limit)}).size).toBe(from);
	});

	it.each<[SkyEventDetails, object]>([
		[{type: SKY_EVENT_TYPES.GRAZER, asteroid: ASTEROID}, {type: "grazer", asteroid: WIRE_ASTEROID}],
		[{type: SKY_EVENT_TYPES.FIREBALL, startMapId: 1, endMapId: 2, impactEnergy: 3}, {type: "fireball", startMapId: 1, endMapId: 2}],
		[{type: SKY_EVENT_TYPES.FULL_MOON, peak: 1_000}, {type: "fullMoon"}],
		[{type: SKY_EVENT_TYPES.ECLIPSE, body: "sun", kind: "total", peak: 1_000}, {type: "eclipse", body: "sun", kind: "total", peak: 1_000}],
		[{type: SKY_EVENT_TYPES.AURORA, kp: 7, band: "celestrum"}, {type: "aurora", band: "celestrum"}],
		[{type: SKY_EVENT_TYPES.AURORA_FORECAST, kp: 6}, {type: "auroraForecast"}]
	])("sends only what is told of an event: $type", (details, wire) => {
		expect(skyEventView(event(details))).toEqual({startDate: 500, endDate: 1_500, details: wire});
	});

	it("tells an observation with its rewards and what the aurora did to the pet", async () => {
		const rewards = {reward: {money: 100, experience: 80}, questReward: {money: 250, experience: 200}};
		const auroraPet = {pet: {petTypeId: 4, petSex: "f" as const}, becameIridescent: true};
		expect(received(await SkyServerTranslator.observe(CONTEXT, makePacket(CommandSkyObservePacketRes, {
			hasTelescope: true, moonPhase: "fullMoon", isNight: true,
			observation: {event: event({type: SKY_EVENT_TYPES.AURORA, kp: 7, band: "north"}), ...rewards, auroraPet}
		})))).toEqual({
			hasTelescope: true, moonPhase: "fullMoon", isNight: true,
			observation: {event: {startDate: 500, endDate: 1_500, details: {type: "aurora", band: "north"}}, ...rewards, auroraPet}
		});
	});

	it("tells a quiet sky and the next rendezvous", async () => {
		expect(received(await SkyServerTranslator.observe(CONTEXT, makePacket(CommandSkyObservePacketRes, {
			hasTelescope: true, moonPhase: "newMoon", isNight: false, nextRendezvous: event({type: SKY_EVENT_TYPES.RENDEZVOUS, asteroid: ASTEROID})
		})))).toEqual({
			hasTelescope: true, moonPhase: "newMoon", isNight: false,
			nextRendezvous: {startDate: 500, endDate: 1_500, details: {type: "rendezvous", asteroid: WIRE_ASTEROID}}
		});
	});

	it("tells what the astronomer sees in the same shape", async () => {
		const packet = makePacket(SmallEventSpacePacket, {
			telescopeGiven: true,
			dayObject: ASTEROID,
			agenda: [event({type: SKY_EVENT_TYPES.RENDEZVOUS, asteroid: ASTEROID})],
			sceneries: ["forest"]
		});
		expect((await translateSmallEventResult("SmallEventSpacePacket", received(packet))).data).toEqual({
			telescopeGiven: true,
			dayObject: WIRE_ASTEROID,
			agenda: [{startDate: 500, endDate: 1_500, details: {type: "rendezvous", asteroid: WIRE_ASTEROID}}],
			sceneries: ["forest"]
		});
	});
});

describe("the place and the karma of an answered small event", () => {
	it("travel along with its result", async () => {
		expect(await choiceResult(makePacket(SmallEventInteractOtherPlayersAcceptToGivePoorPacket, {karma: 1, karmaTier: "wellKnown", sceneries: ["coast"]})))
			.toEqual({result: {event: "interactPoor", outcome: "donated"}, karma: 1, karmaTier: "wellKnown", sceneries: ["coast"]});
		expect(await choiceResult(makePacket(SmallEventInteractOtherPlayersAcceptToGivePoorPacket, {}))).toEqual({result: {event: "interactPoor", outcome: "donated"}});
	});

	it("tell an offering which weighed more under the vibration", async () => {
		const offering = {amount: 100, newPoolAmount: 300, poolThreshold: 500, blessingTriggered: false, blessingType: 0, bonusGems: 0, bonusItemGiven: false, badgeAwarded: false};
		expect(await choiceResult(makePacket(SmallEventAltarContributedPacket, {...offering, stonesVibrating: true}))).toMatchObject({result: {stonesVibrating: true}});
		expect(await choiceResult(makePacket(SmallEventAltarContributedPacket, {...offering, stonesVibrating: false}))).not.toHaveProperty("result.stonesVibrating");
	});
});
