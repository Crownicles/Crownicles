import {
	afterEach, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/smallEvents/space";
import "../../src/packetHandlers/handlers/smallEvents/crater";
import "../../src/packetHandlers/handlers/smallEvents/altar";
import "../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import { makePacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventSpacePacket } from "../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { SmallEventCraterPacket } from "../../../Lib/src/packets/smallEvents/SmallEventCraterPacket";
import { SmallEventAltarContributedPacket } from "../../../Lib/src/packets/smallEvents/SmallEventAltarPacket";
import { ReactionCollectorAltar } from "../../../Lib/src/packets/interaction/ReactionCollectorAltar";
import {
	SkyAsteroid, SkyEventDetails, SkyEventView
} from "../../../Lib/src/types/SkyEvent";
import { Badge } from "../../../Lib/src/types/Badge";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { DiscordConstants } from "../../src/DiscordConstants";
import {
	answeredClick, collectorPacket, componentsOf, dispatch, embedsOf, expectFullyTranslated, FakeCommand, fakeCommand, lastMessage, setupRendering,
	singleMessage
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

const DATE = 1_800_000_000_000;
const TIME = "<t:1800000000:F> (<t:1800000000:R>)";
const END = "<t:1800003600:t>";

function asteroid(overrides: Partial<SkyAsteroid> = {}): SkyAsteroid {
	return {
		name: "Vesperine",
		distanceLunar: 2.5,
		diameterMeters: 30,
		hazardous: false,
		closeApproach: DATE,
		...overrides
	};
}

function skyEvent(details: SkyEventDetails): SkyEventView {
	return {
		startDate: DATE,
		endDate: DATE + 3_600_000,
		details
	};
}

function spacePacket(overrides: Partial<SmallEventSpacePacket> = {}): SmallEventSpacePacket {
	return makePacket(SmallEventSpacePacket, {
		telescopeGiven: false,
		dayObject: asteroid(),
		agenda: [],
		...overrides
	});
}

function descriptionOf(command: FakeCommand): string {
	return embedsOf(lastMessage(command.interaction))[0].description ?? "";
}

/**
 * Meet the astronomer and wait for the end of their observation of the sky
 */
async function meetAstronomer(packet: SmallEventSpacePacket): Promise<string> {
	const command = fakeCommand("Hero");
	await dispatch(command.context, packet);
	await vi.advanceTimersByTimeAsync(DiscordConstants.ASTRONOMER_SEARCH_DELAY_MS);
	expect(command.interaction.messages).toHaveLength(2);
	return descriptionOf(command);
}

describe("astronomer small event", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("first shows the astronomer watching the sky, then tells what they see after a delay", async () => {
		const command = fakeCommand("Hero");

		await dispatch(command.context, spacePacket());

		const searching = descriptionOf(command);
		expect(searching.startsWith(CrowniclesIcons.smallEvents.space)).toBe(true);
		expect(searching).toContain("Ambroise Longue-Vue");
		expect(searching).toContain(`\n\n${CrowniclesIcons.other.telescope} *`);
		expect(searching).not.toContain("Vesperine");

		await vi.advanceTimersByTimeAsync(DiscordConstants.ASTRONOMER_SEARCH_DELAY_MS - 1);
		expect(command.interaction.messages).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(1);

		expect(command.interaction.messages).toHaveLength(2);
		const findings = descriptionOf(command);
		// The meeting stays, the search sentence is replaced by the findings
		expect(findings.split("\n\n")[0]).toBe(searching.split("\n\n")[0]);
		expect(findings).not.toContain(searching.split("\n\n")[1]);
		expect(findings).toContain("**Vesperine**");
		expect(findings).toContain("haut comme une tour du château");
		expect(findings).toContain("2,5 fois la distance de la Lune");
		expect(findings).not.toContain("surveille de près");
		expect(findings).toContain("Il n'attend rien de particulier dans les deux prochains jours.");
		expect(findings).not.toContain("lunette de cuivre et vous montre");
		expect(findings).not.toContain("Carnet du ciel");
		expect(findings).not.toContain("boule de feu");
	});

	it.each([
		[4, "pas plus gros qu'une charrette"],
		[5, "grand comme une maison"],
		[200, "large comme Village Coco"],
		[999, "grand comme Ville Forte tout entière"],
		[5000, "aussi grand qu'une montagne"]
	])("compares an asteroid of %i meters to something of the game world", async (diameterMeters, size) => {
		expect(await meetAstronomer(spacePacket({ dayObject: asteroid({ diameterMeters }) }))).toContain(size);
	});

	it("points out a hazardous asteroid", async () => {
		const findings = await meetAstronomer(spacePacket({ dayObject: asteroid({ hazardous: true }) }));

		expect(findings).toContain("la Lune. C'est l'un de ceux qu'il surveille de près.");
	});

	it("only tells the sky is covered when there is no asteroid of the day", async () => {
		const findings = await meetAstronomer(spacePacket({ dayObject: undefined }));

		expect(findings).toMatch(/nuages lui cachent le ciel|ciel est couvert/u);
		expect(findings).not.toContain("distance de la Lune");
	});

	it("tells the telescope gift, the notebook reward and the fireball before the sky", async () => {
		const findings = await meetAstronomer(spacePacket({
			telescopeGiven: true,
			questReward: {
				money: 50, experience: 40
			},
			fireball: skyEvent({
				type: "fireball", startMapId: 1, endMapId: 2, impactEnergy: 0.5
			})
		}));

		const [, gift, reward, fireball, dayObject] = findings.split("\n\n");
		expect(gift).toContain("lunette de cuivre");
		expect(gift).toContain("</inventory:0>");
		expect(reward).toContain("Carnet du ciel");
		expect(reward).toContain("**+50**");
		expect(reward).toContain("**+40**");
		expect(reward).not.toContain("Observateur du ciel");
		expect(fireball).toContain("boule de feu");
		expect(fireball).toMatch(/entre \*\*.+\*\* et \*\*.+\*\*/u);
		expect(dayObject).toContain("Vesperine");
	});

	it("announces the badge of the finished notebook", async () => {
		const findings = await meetAstronomer(spacePacket({
			questReward: {
				money: 50, experience: 40, badge: Badge.SKY_OBSERVER
			}
		}));

		expect(findings).toContain(`${CrowniclesIcons.badges[Badge.SKY_OBSERVER]} Vous obtenez le badge **Observateur du ciel**`);
	});

	it("announces a penumbral eclipse of the Moon as a mere veil", async () => {
		const findings = await meetAstronomer(spacePacket({
			agenda: [
				skyEvent({
					type: "eclipse", body: "moon", kind: "penumbral", peak: DATE
				})
			]
		}));

		expect(findings).toContain(`${CrowniclesIcons.sky.eclipse} ${TIME} : la Lune se voilera légèrement au bord de l'ombre de la Terre.`);
	});

	it("lists every event of the agenda with its date and the time left before it", async () => {
		const findings = await meetAstronomer(spacePacket({
			agenda: [
				skyEvent({
					type: "rendezvous", asteroid: asteroid({ name: "Alba" })
				}),
				skyEvent({
					type: "grazer", asteroid: asteroid({ name: "Brume" })
				}),
				skyEvent({
					type: "fullMoon", peak: DATE
				}),
				skyEvent({
					type: "eclipse", body: "sun", kind: "total", peak: DATE
				}),
				skyEvent({
					type: "eclipse", body: "moon", kind: "partial", peak: DATE
				}),
				skyEvent({
					type: "aurora", kp: 8, band: "continent"
				}),
				skyEvent({
					type: "auroraForecast", kp: 6
				})
			]
		}));

		const agenda = findings.split("\n\n").find(paragraph => paragraph.startsWith("Voici ce qu'il attend"));
		const [, ...entries] = agenda?.split("\n") ?? [];
		expect(entries).toEqual([
			`${CrowniclesIcons.sky.asteroid} ${TIME} : **Alba** passe, à observer à la lunette jusqu'à ${END}.`,
			`${CrowniclesIcons.sky.grazer} ${TIME} : le petit astre **Brume** passe plus près que la Lune, et les Pierres-Échos vibreront jusqu'à ${END}.`,
			`${CrowniclesIcons.sky.fullMoon} ${TIME} : la pleine lune.`,
			`${CrowniclesIcons.sky.eclipse} ${TIME} : la Lune cachera le Soleil.`,
			`${CrowniclesIcons.sky.eclipse} ${TIME} : la Lune entrera dans l'ombre de la Terre.`,
			`${CrowniclesIcons.sky.aurora} ${TIME} : une aurore éclairera le ciel, sur toute la Contrée.`,
			`${CrowniclesIcons.sky.aurora} ${TIME} : une aurore pourrait apparaître.`
		]);
	});

	it("survives a message deleted before the end of the observation", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, spacePacket());
		const editReply = vi.spyOn(command.interaction, "editReply").mockRejectedValue(new Error("Unknown message"));

		await vi.advanceTimersByTimeAsync(DiscordConstants.ASTRONOMER_SEARCH_DELAY_MS);

		expect(editReply).toHaveBeenCalledOnce();
	});

	it("displays nothing for a command which is not known anymore", async () => {
		const command = fakeCommand("Hero");
		command.discord.interaction = "forgotten-command";

		await dispatch(command.context, spacePacket());
		await vi.advanceTimersByTimeAsync(DiscordConstants.ASTRONOMER_SEARCH_DELAY_MS);

		expect(command.interaction.messages).toHaveLength(0);
	});
});

describe("crater small event", () => {
	function craterPacket(overrides: Partial<SmallEventCraterPacket> = {}): SmallEventCraterPacket {
		return makePacket(SmallEventCraterPacket, {
			road: {
				startMapId: 1, endMapId: 2
			},
			loot: [
				{
					materialId: 91, quantity: 2
				},
				{
					materialId: 1, quantity: 1
				}
			],
			...overrides
		});
	}

	it("tells the road of the crater and lists the materials found in it", async () => {
		const command = fakeCommand("Hero");

		await dispatch(command.context, craterPacket());

		const [embed] = embedsOf(singleMessage(command.interaction));
		const [story, loot, reward] = embed.description?.split("\n\n") ?? [];
		expect(story.startsWith(CrowniclesIcons.smallEvents.crater)).toBe(true);
		expect(story).toMatch(/entre \*\*.+\*\* et \*\*.+\*\*/u);
		expect(loot.split("\n")).toEqual([
			`${CrowniclesIcons.materials[91]} **Fer météorique** x2`,
			expect.stringMatching(/^.+ \*\*.+\*\* x1$/u)
		]);
		expect(reward).toBeUndefined();
	});

	it("adds the reward of the sky notebook", async () => {
		const command = fakeCommand("Hero");

		await dispatch(command.context, craterPacket({
			questReward: {
				money: 250, experience: 200
			}
		}));

		const [embed] = embedsOf(singleMessage(command.interaction));
		expect(embed.description?.split("\n\n")[2]).toContain("**+250**");
		expect(embed.description?.split("\n\n")[2]).toContain("**+200**");
	});

	it("displays nothing for a command which is not known anymore", async () => {
		const command = fakeCommand("Hero");
		command.discord.interaction = "forgotten-command";

		await dispatch(command.context, craterPacket());

		expect(command.interaction.messages).toHaveLength(0);
	});
});

describe("altar while the stones vibrate", () => {
	const VIBRATION = "La pierre vibre sous un astre passé tout près";
	const WEIGHED_DOUBLE = "Sous la vibration, votre offrande a compté double.";

	async function altarMenu(stonesVibrating: boolean): Promise<string> {
		const {
			interaction, context
		} = fakeCommand("Hero");
		await dispatch(context, collectorPacket(new ReactionCollectorAltar([10, 100], {
			amount: 500, threshold: 1000
		}, stonesVibrating)));
		const message = singleMessage(interaction);
		expect(componentsOf(message)).toHaveLength(3);
		return embedsOf(message)[0].description ?? "";
	}

	it("warns that the offerings count double before the player chooses", async () => {
		const vibrating = await altarMenu(true);

		expect(vibrating).toContain(`${CrowniclesIcons.sky.grazer} ${VIBRATION}`);
		expect(vibrating).toContain("compte double");
		expect(await altarMenu(false)).not.toContain(VIBRATION);
	});

	async function contribution(stonesVibrating: boolean): Promise<string> {
		const command = fakeCommand("Hero");
		const {
			click, context
		} = answeredClick(command);
		await dispatch(context, makePacket(SmallEventAltarContributedPacket, {
			amount: 100,
			blessingTriggered: false,
			blessingType: 0,
			newPoolAmount: 700,
			poolThreshold: 1000,
			bonusGems: 0,
			bonusItemGiven: false,
			badgeAwarded: false,
			stonesVibrating
		}));
		const message = click.messages.at(-1)!;
		expectFullyTranslated(message);
		return embedsOf(message)[0].description ?? "";
	}

	it("tells that the offering counted double", async () => {
		expect(await contribution(true)).toContain(WEIGHED_DOUBLE);
		expect(await contribution(false)).not.toContain(WEIGHED_DOUBLE);
	});
});
