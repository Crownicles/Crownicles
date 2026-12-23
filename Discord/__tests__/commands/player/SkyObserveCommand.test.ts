import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/CrowniclesShard", async () => (await import("../../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../../src/packetHandlers/handlers/commands/player/SkyObserveCommandPacketHandlers";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandSkyObservePacketRes, SkyObservationResult
} from "../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import {
	SkyAsteroid, SkyEventDetails, SkyEventView
} from "../../../../Lib/src/types/SkyEvent";
import { PetBasicInfo } from "../../../../Lib/src/types/PetBasicInfo";
import { Badge } from "../../../../Lib/src/types/Badge";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	answeredClick, dispatch, embedsOf, expectFullyTranslated, fakeCommand, RenderedEmbed, setupRendering, singleMessage
} from "../../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

const DATE = 1_800_000_000_000;
const TIME = "<t:1800000000:F> (<t:1800000000:R>)";
const END = "<t:1800003600:t>";
const REWARD_LINE = `Vous gagnez **60** ${CrowniclesIcons.unitValues.money} et **40** ${CrowniclesIcons.unitValues.xp}.`;

function asteroid(overrides: Partial<SkyAsteroid> = {}): SkyAsteroid {
	return {
		name: "Vesperine",
		distanceLunar: 3,
		diameterMeters: 10,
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

function observation(details: SkyEventDetails, overrides: Partial<SkyObservationResult> = {}): SkyObservationResult {
	return {
		event: skyEvent(details),
		reward: {
			money: 60, experience: 40
		},
		...overrides
	};
}

function pet(overrides: Partial<PetBasicInfo> = {}): PetBasicInfo {
	return {
		petTypeId: 1,
		petSex: "m",
		petNickname: "Rex",
		...overrides
	};
}

function response(overrides: Partial<CommandSkyObservePacketRes> = {}): CommandSkyObservePacketRes {
	return makePacket(CommandSkyObservePacketRes, {
		hasTelescope: true,
		moonPhase: "fullMoon",
		isNight: true,
		...overrides
	});
}

async function observe(overrides: Partial<CommandSkyObservePacketRes> = {}): Promise<RenderedEmbed> {
	const command = fakeCommand("Hero");
	await dispatch(command.context, response(overrides));
	return embedsOf(singleMessage(command.interaction))[0];
}

async function paragraphsOf(overrides: Partial<CommandSkyObservePacketRes>): Promise<string[]> {
	return (await observe(overrides)).description?.split("\n\n") ?? [];
}

describe("sky observation", () => {
	it("tells a player without telescope who may give them one, and nothing about the sky", async () => {
		const embed = await observe({
			hasTelescope: false,
			nextRendezvous: skyEvent({
				type: "rendezvous", asteroid: asteroid()
			})
		});

		expect(embed.author?.name).toBe("Hero observe le ciel");
		expect(embed.description).toBe("Vous n'avez pas encore de lunette. Un astronome parcourt les routes du continent : il en a peut-être une pour vous.");
	});

	it.each([
		[
			"newMoon",
			true,
			`${CrowniclesIcons.sky.moonPhases.newMoon} La nouvelle lune reste invisible. Il fait nuit.`
		],
		[
			"waningCrescent",
			false,
			`${CrowniclesIcons.sky.moonPhases.waningCrescent} Il ne reste de la Lune qu'un fin croissant. Il fait jour.`
		]
	] as const)("describes the moon (%s) of a quiet sky", async (moonPhase, isNight, end) => {
		const embed = await observe({
			moonPhase, isNight
		});

		expect(embed.description).toBe(`Vous parcourez le ciel à la lunette, sans rien remarquer de nouveau. ${end}`);
	});

	it.each(["rendezvous", "grazer"] as const)("tells the next %s announced by the astronomer", async type => {
		const [, next] = await paragraphsOf({
			nextRendezvous: skyEvent({
				type, asteroid: asteroid({ name: "Alba" })
			})
		});

		expect(next).toBe(`L'astronome vous a annoncé un rendez-vous : **Alba**, ${TIME}, à observer jusqu'à ${END}.`);
	});

	it("announces no rendezvous about an event which is not an asteroid", async () => {
		const paragraphs = await paragraphsOf({
			nextRendezvous: skyEvent({
				type: "fullMoon", peak: DATE
			})
		});

		expect(paragraphs).toHaveLength(1);
	});

	it("shows the asteroid of a rendezvous and the reward of its observation", async () => {
		const paragraphs = await paragraphsOf({
			observation: observation({
				type: "rendezvous", asteroid: asteroid()
			})
		});

		expect(paragraphs).toEqual(["Vous trouvez **Vesperine** dans votre lunette, un astre grand comme une maison qui file à 3 fois la distance de la Lune.", REWARD_LINE]);
	});

	it.each(["rendezvous", "grazer"] as const)("points out a hazardous asteroid seen at a %s", async type => {
		const [seen] = await paragraphsOf({
			observation: observation({
				type, asteroid: asteroid({ hazardous: true })
			})
		});

		expect(seen).toContain("**Vesperine**");
		expect(seen.endsWith("Les astronomes le tiennent pour dangereux et le suivent de près.")).toBe(true);
	});

	it.each([
		[
			{
				type: "grazer", asteroid: asteroid()
			},
			"plus près que la Lune"
		],
		[
			{
				type: "fullMoon", peak: DATE
			},
			"La pleine lune remplit votre lunette."
		],
		[
			{
				type: "eclipse", body: "sun", kind: "total", peak: DATE
			},
			"La Lune passe devant le Soleil"
		],
		[
			{
				type: "eclipse", body: "moon", kind: "total", peak: DATE
			},
			"La Lune entre dans l'ombre de la Terre"
		],
		[
			{
				type: "aurora", kp: 7, band: "celestrum"
			},
			"Des voiles verts et roses dansent"
		]
	] satisfies [SkyEventDetails, string][])("describes what is seen of %o", async (details, expected) => {
		const [seen, reward] = await paragraphsOf({ observation: observation(details) });

		expect(seen).toContain(expected);
		expect(seen).not.toContain("dangereux");
		expect(reward).toBe(REWARD_LINE);
	});

	it("tells that a penumbral eclipse of the Moon only veils it", async () => {
		const [seen] = await paragraphsOf({
			observation: observation({
				type: "eclipse", body: "moon", kind: "penumbral", peak: DATE
			})
		});

		expect(seen).toContain("Elle se voile si peu");
		expect(seen).not.toContain("La Lune entre dans l'ombre de la Terre");
	});

	it("says nothing of the daylight during an eclipse of the Sun, which may peak before dawn", async () => {
		const [seen] = await paragraphsOf({
			isNight: false,
			observation: observation({
				type: "eclipse", body: "sun", kind: "partial", peak: DATE
			})
		});

		expect(seen).not.toContain("jour");
	});

	it("tells that an eclipse of the Sun seen at night is followed through the figures of the astronomer", async () => {
		const [seen] = await paragraphsOf({
			isNight: true,
			observation: observation({
				type: "eclipse", body: "sun", kind: "total", peak: DATE
			})
		});

		expect(seen).toContain("il fait nuit ici");
		expect(seen).not.toContain("lunette d'un verre noirci");
	});

	it("tells that the telescope is covered to look at an eclipse of the Sun by day", async () => {
		const [seen] = await paragraphsOf({
			isNight: false,
			observation: observation({
				type: "eclipse", body: "sun", kind: "total", peak: DATE
			})
		});

		expect(seen).toContain("lunette d'un verre noirci");
	});

	it.each(["total", "penumbral"] as const)("tells that a %s eclipse of the Moon seen by day is followed through the figures of the astronomer", async kind => {
		const [seen] = await paragraphsOf({
			isNight: false,
			observation: observation({
				type: "eclipse", body: "moon", kind, peak: DATE
			})
		});

		expect(seen).toContain("il fait jour ici");
	});

	it("adds the progress of the sky notebook and its badge", async () => {
		const paragraphs = await paragraphsOf({
			observation: observation({
				type: "fullMoon", peak: DATE
			}, {
				questReward: {
					money: 500, experience: 400, badge: Badge.SKY_OBSERVER
				}
			})
		});

		expect(paragraphs).toHaveLength(3);
		const [notebook, badge] = paragraphs[2].split("\n");
		expect(notebook).toContain("Carnet du ciel");
		expect(notebook).toContain("**+500**");
		expect(notebook).toContain("**+400**");
		expect(badge).toContain("**Observateur du ciel**");
	});
});

describe("pet watching an aurora", () => {
	const AURORA: SkyEventDetails = {
		type: "aurora", kp: 8, band: "continent"
	};

	async function petLine(basicPet: PetBasicInfo, becameIridescent: boolean): Promise<string> {
		const paragraphs = await paragraphsOf({
			observation: observation(AURORA, {
				auroraPet: {
					pet: basicPet, becameIridescent
				}
			})
		});
		expect(paragraphs).toHaveLength(3);
		return paragraphs[1];
	}

	it.each([
		["m", "**le voilà irisé**"],
		["f", "**la voilà irisée**"]
	] as const)("tells that a pet (%s) keeps the colors of the aurora", async (petSex, expected) => {
		const line = await petLine(pet({
			petSex, iridescent: true
		}), true);

		expect(line).toContain("**Rex**");
		expect(line).toContain(expected);
		expect(line).toContain(CrowniclesIcons.other.iridescentPet);
	});

	it("tells that an iridescent pet already had those colors", async () => {
		const line = await petLine(pet({ iridescent: true }), false);

		expect(line).toContain("**Rex**, déjà aux couleurs d'une aurore");
	});

	it("tells that a pet did not keep the colors", async () => {
		const line = await petLine(pet(), false);

		expect(line).toContain("**Rex** regarde les lumières à vos côtés, sans en garder les couleurs.");
	});

	it("tells that a pet away on expedition missed the lights", async () => {
		const [, line] = await paragraphsOf({
			observation: observation(AURORA, {
				auroraPet: {
					pet: pet(), becameIridescent: false, away: true
				}
			})
		});

		expect(line).toContain("**Rex** explore au loin et ne changera pas de couleur cette nuit.");
	});

	it("names a pet without nickname after its type", async () => {
		const line = await petLine(pet({ petNickname: undefined }), false);

		expect(line).toMatch(/\*\*[^*]+\*\* regarde les lumières/u);
		expect(line).not.toContain("Rex");
	});
});

describe("answer to the inventory button", () => {
	it("is displayed in the reply to the click, leaving the inventory as it is", async () => {
		const command = fakeCommand("Hero");
		const {
			click, context
		} = answeredClick(command);

		await dispatch(context, response());

		expect(command.interaction.messages).toHaveLength(0);
		expect(click.messages).toHaveLength(1);
		expectFullyTranslated(click.messages[0]);
		expect(embedsOf(click.messages[0])[0].author?.name).toBe("Hero observe le ciel");
	});

	it("displays nothing for a command which is not known anymore", async () => {
		const command = fakeCommand("Hero");
		command.discord.interaction = "forgotten-command";

		await dispatch(command.context, response());

		expect(command.interaction.messages).toHaveLength(0);
	});
});
