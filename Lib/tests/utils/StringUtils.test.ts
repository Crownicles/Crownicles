import { describe, it, expect } from 'vitest';
import {
	discordIdToMention, escapeUsername, getChannelMention, getMention, isAnEmoji, isAnId, progressBar,
	toSignedPercent
} from "../../src/utils/StringUtils";
import { findTextIssue, normalizeText } from "../../src/utils/TextRuleUtils";
import { TEXT_ISSUES, TextRuleConstants } from "../../src/constants/TextRuleConstants";

describe('progressBar', () => {
	it('should create a 50% progress bar correctly', () => {
		const result = progressBar(50, 100);
		expect(result).toBe("```[▇▇▇▇▇▇▇▇▇▇——————————]50%```");
	});

	it('should create a 100% progress bar correctly', () => {
		const result = progressBar(100, 100);
		expect(result).toBe("```[▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇]100%```");
	});

	it('should create a 0% progress bar correctly', () => {
		const result = progressBar(0, 100);
		expect(result).toBe("```[————————————————————]0%```");
	});

	it('should handle negative values by setting progress to 0%', () => {
		const result = progressBar(-50, 100);
		expect(result).toBe("```[————————————————————]0%```");
	});

	it('should handle NaN values by setting progress to 0%', () => {
		const result = progressBar(NaN, 100);
		expect(result).toBe("```[————————————————————]0%```");
	});

	it('should handle Infinity values by setting progress to 0%', () => {
		const result = progressBar(Infinity, 100);
		expect(result).toBe("```[————————————————————]0%```");
	});

	it('should cap progress at 100% when value exceeds maxValue', () => {
		const result = progressBar(150, 100);
		expect(result).toBe("```[▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇]100%```");
	});

	it('should handle decimal values correctly', () => {
		const result = progressBar(33.33, 100);
		expect(result).toBe("```[▇▇▇▇▇▇▇—————————————]33%```");
	});
});

describe("escapeUsername", () => {
	it("removes the discord formatting characters", () => {
		expect(escapeUsername("*b_o|l`d*")).toBe("bold");
	});

	it("replaces a name made only of formatting characters by a dot", () => {
		expect(escapeUsername("**__")).toBe(".");
	});
});

describe("discord mentions", () => {
	it("formats user and channel mentions", () => {
		expect(discordIdToMention("123")).toBe("<@123>");
		expect(getMention("456")).toBe("<@456>");
		expect(getChannelMention("789")).toBe("<#789>");
	});
});

describe("isAnId", () => {
	it("recognises a keycloak id", () => {
		expect(isAnId("0a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d")).toBe(true);
	});

	it.each([
		"0A1B2C3D-4E5F-6A7B-8C9D-0E1F2A3B4C5D",
		"0a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5",
		"x0a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d",
		"0a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5dx",
		"0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d",
		"0a1b2c3-d4e5f-6a7b-8c9d-0e1f2a3b4c5d",
		"0a1b2c3d-4e5-f6a7b-8c9d-0e1f2a3b4c5d",
		"0a1b2c3d-4e5f-6a7-b8c9d-0e1f2a3b4c5d",
		"0a1b2c3d-4e5f-6a7b-8c9-d0e1f2a3b4c5d",
		"0a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5g",
		"123456789012345678"
	])("refuses %j", value => {
		expect(isAnId(value)).toBe(false);
	});
});

describe("isAnEmoji", () => {
	it("detects an emoji anywhere in the string", () => {
		expect(isAnEmoji("🍎")).toBe(true);
		expect(isAnEmoji("an apple 🍎")).toBe(true);
		expect(isAnEmoji("an apple")).toBe(false);
	});
});

describe("toSignedPercent", () => {
	it("converts a ratio into a rounded signed percentage", () => {
		expect(toSignedPercent(0.8)).toBe(-20);
		expect(toSignedPercent(1.2)).toBe(20);
		expect(toSignedPercent(1)).toBeCloseTo(0);
		expect(toSignedPercent(1.126)).toBe(13);
	});
});

describe("findTextIssue", () => {
	it.each([
		["Les Rois", null],
		["Les  Rois", { kind: TEXT_ISSUES.DOUBLE_SPACE }],
		["L'Ordre", null],
		["1!", null],
		["Rééduqués", null],
		["créée", null],
		["préétabli", null],
		["L'Élu", null],
		["Zoé et Léa", null],
		["Brûlé-Joë", null],
		["Été 2024", null],
		["a12 34", null],
		["aéééb", { kind: TEXT_ISSUES.TRIPLE_ACCENT }],
		["éàêbcd", { kind: TEXT_ISSUES.TRIPLE_ACCENT }],
		["ab-.cd", { kind: TEXT_ISSUES.DOUBLE_PUNCTUATION }],
		["L''Ordre", { kind: TEXT_ISSUES.DOUBLE_PUNCTUATION }],
		["Rois!!", { kind: TEXT_ISSUES.DOUBLE_PUNCTUATION }],
		["12 34", { kind: TEXT_ISSUES.DIGITS_ONLY }],
		["Caféé", null],
		["Rois_", { kind: TEXT_ISSUES.FORBIDDEN_CHARACTER, character: "_" }],
		["Rois👑", { kind: TEXT_ISSUES.FORBIDDEN_CHARACTER, character: "👑" }],
		["a", { kind: TEXT_ISSUES.TOO_SHORT }],
		["abcdefghijklmnop", { kind: TEXT_ISSUES.TOO_LONG }]
	])("judges the guild name %j", (name, issue) => {
		expect(findTextIssue(name, TextRuleConstants.GUILD_NAME)).toEqual(issue);
	});

	it("uses the length of the field it checks", () => {
		expect(findTextIssue("Rex", TextRuleConstants.GUILD_NAME)).toBeNull();
		expect(findTextIssue("Re", TextRuleConstants.PET_NICKNAME)).toEqual({ kind: TEXT_ISSUES.TOO_SHORT });
	});
});

describe("normalizeText", () => {
	it("keeps what a mobile keyboard types acceptable", () => {
		expect(normalizeText(" L’Ordre ")).toBe("L'Ordre");
	});
});
