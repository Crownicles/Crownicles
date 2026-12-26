import {
	describe, expect, it
} from "vitest";
import {
	ACCOUNT_DELETION_CODE_LENGTH, generateDeletionCode, verifyDeletionCode
} from "../../src/utils/AccountDeletionCode";

const SECRET = "test-secret";

describe("account deletion code", () => {
	const code = generateDeletionCode("player-1", SECRET);

	it("is short, stable, and proper to an account and to the secret", () => {
		expect(code).toMatch(new RegExp(`^[0-9A-F]{${ACCOUNT_DELETION_CODE_LENGTH}}$`, "u"));
		expect(generateDeletionCode("player-1", SECRET)).toBe(code);
		expect(generateDeletionCode("player-2", SECRET)).not.toBe(code);
		expect(generateDeletionCode("player-1", "another-secret")).not.toBe(code);
	});

	it("is accepted as a player may type it, and refused for another account", () => {
		expect(verifyDeletionCode("player-1", ` ${code.toLowerCase()} `, SECRET)).toBe(true);
		expect(verifyDeletionCode("player-2", code, SECRET)).toBe(false);
	});

	it("refuses a truncated or empty code instead of failing", () => {
		expect(verifyDeletionCode("player-1", code.slice(1), SECRET)).toBe(false);
		expect(verifyDeletionCode("player-1", "", SECRET)).toBe(false);
	});
});
