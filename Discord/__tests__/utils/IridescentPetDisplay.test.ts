import {
	describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
import { DisplayUtils } from "../../src/utils/DisplayUtils";
import { getPetDisplayString } from "../../src/commands/pet/expedition/ExpeditionDisplayUtils";
import { LANGUAGE } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { OwnedPet } from "../../../Lib/src/types/OwnedPet";

const MARK = ` ${CrowniclesIcons.other.iridescentPet}`;

function ownedPet(iridescent?: boolean): OwnedPet {
	return {
		typeId: 1,
		sex: "m",
		rarity: 3,
		nickname: "Rex",
		loveLevel: 2,
		iridescent
	};
}

describe.each([
	[
		"the inline display",
		(iridescent?: boolean): string => DisplayUtils.getOwnedPetInlineDisplay(ownedPet(iridescent), LANGUAGE.FRENCH)
	],
	[
		"the expedition display",
		(iridescent?: boolean): string => getPetDisplayString({
			petTypeId: 1, petSex: "m", petNickname: "Rex", iridescent
		}, LANGUAGE.FRENCH)
	]
])("%s of a pet", (_name, display) => {
	it("marks an iridescent pet after its name, and no other", () => {
		expect(display(true)).toContain("Rex");
		expect(display(true)).toBe(`${display(false)}${MARK}`);
		expect(display(undefined)).toBe(display(false));
		expect(display(false)).not.toContain(CrowniclesIcons.other.iridescentPet);
	});
});

describe("field display of an owned pet", () => {
	it("marks an iridescent pet after its type, and no other", () => {
		const typeName = DisplayUtils.getPetTypeName(LANGUAGE.FRENCH, 1, "m");
		const iridescent = DisplayUtils.getOwnedPetFieldDisplay(ownedPet(true), LANGUAGE.FRENCH);
		const plain = DisplayUtils.getOwnedPetFieldDisplay(ownedPet(false), LANGUAGE.FRENCH);

		expect(iridescent).toContain(`${typeName}${MARK}`);
		expect(iridescent.replace(MARK, "")).toBe(plain);
		expect(plain).not.toContain(CrowniclesIcons.other.iridescentPet);
	});
});
