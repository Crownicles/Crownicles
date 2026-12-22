import {
	afterEach, describe, expect, it, vi
} from "vitest";

const interaction = vi.hoisted(() => ({
	userLanguage: "fr",
	user: {
		displayName: "Tester",
		displayAvatarURL: (): string => "https://avatar"
	},
	editReply: vi.fn()
}));
vi.mock("../../src/bot/CrowniclesShard", () => ({
	crowniclesClient: {}
}));
vi.mock("../../src/bot/DiscordCache", () => ({
	DiscordCache: { getInteraction: vi.fn(() => interaction) }
}));
vi.mock("../../../Lib/src/logs/CrowniclesLogger", () => ({
	CrowniclesLogger: { info: vi.fn() }
}));
const sentMessage = vi.hoisted(() => ({ embed: null as unknown }));
vi.mock("../../src/messages/CrowniclesButtonReactionMessage", () => ({
	CrowniclesButtonReactionMessage: class {
		constructor(_interaction: unknown, options: { embed: unknown }) {
			sentMessage.embed = options.embed;
		}

		send(): Promise<null> {
			return Promise.resolve(null);
		}
	}
}));

import FindPetSmallEventHandler from "../../src/packetHandlers/handlers/smallEvents/findPet";
import PetSmallEventHandler from "../../src/packetHandlers/handlers/smallEvents/pet";
import { fightPetCollector } from "../../src/smallEvents/fightPet";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventFindPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import { SmallEventPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventPetPacket";
import { ReactionCollectorFightPetPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorFightPet";
import { SexTypeShort } from "../../../Lib/src/constants/StringConstants";
import { CrowniclesEmbed } from "../../src/messages/CrowniclesEmbed";

const context = { discord: { interaction: "interaction-id" } } as PacketContext;
const PETS = {
	DOG: 1,
	TURTLE: 14,
	SHARK: 77
};

function getRepliedDescription(): string {
	return interaction.editReply.mock.lastCall![0].embeds[0].data.description;
}

describe("Texts that agree with the name of a pet and not with its sex (#5193)", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each<[string, number, SexTypeShort, RegExp]>([
		["a male turtle", PETS.TURTLE, "m", /une \*\*\S+ Tortue\*\* qui semble être blessée/u],
		["a female shark", PETS.SHARK, "f", /un \*\*\S+ Requin\*\* qui semble être blessé\./u],
		["a male dog", PETS.DOG, "m", /un \*\*\S+ Chien\*\* qui semble être blessé\./u],
		["a female dog", PETS.DOG, "f", /une \*\*\S+ Chienne\*\* qui semble être blessée\./u]
	])("finds %s", async (_name, petTypeID, petSex, expected) => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		await new FindPetSmallEventHandler().smallEventFindPet(context, {
			petTypeID,
			petSex,
			isPetReceived: false,
			isPetFood: true
		} as SmallEventFindPetPacket);
		expect(getRepliedDescription()).toMatch(expected);
	});

	it.each<[string, number, boolean, RegExp]>([
		["a male turtle", PETS.TURTLE, false, /nez à nez avec une \S+ \*\*Tortue fâchée\*\*/u],
		["a female shark", PETS.SHARK, true, /nez à nez avec un \S+ \*\*Requin fâché\*\*/u]
	])("fights %s", async (_name, petId, isFemale, expected) => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		await fightPetCollector(context, {
			reactions: [],
			data: {
				data: {
					petId,
					isFemale
				}
			}
		} as unknown as ReactionCollectorFightPetPacket);
		expect((sentMessage.embed as CrowniclesEmbed).data.description).toMatch(expected);
	});

	it.each<[string, number, SexTypeShort, RegExp]>([
		["a male turtle", PETS.TURTLE, "m", /avec une \*\*\S+ Tortue\*\*/u],
		["a female shark", PETS.SHARK, "f", /avec un \*\*\S+ Requin\*\*/u]
	])("meets %s with its own pet", async (_name, randomPetTypeId, randomPetSex, expected) => {
		// The fourth text of this list is the one that names the other animal
		vi.spyOn(Math, "random").mockReturnValue(0.7);
		await new PetSmallEventHandler().smallEventPet(context, {
			interactionName: "loseLife",
			petTypeId: PETS.DOG,
			petSex: "m",
			amount: 5,
			randomPetTypeId,
			randomPetSex
		} as SmallEventPetPacket);
		expect(getRepliedDescription()).toMatch(expected);
	});
});
