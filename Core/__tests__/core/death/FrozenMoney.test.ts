import {
	describe, expect, it
} from "vitest";
import {
	refuseSpendingWhileInDebt, tellMoneyFrozenByDebt
} from "../../../src/core/death/FrozenMoney";
import { MoneyFrozenByDebtError } from "../../../src/core/death/MoneyFrozenByDebtError";
import { ErrorMoneyFrozenByDebtPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { asPlayer } from "../ModelStubs";

const withDebt = (debt: number): Parameters<typeof refuseSpendingWhileInDebt>[0] => asPlayer({
	debt,
	isMoneyFrozen: () => debt > 0
});

describe("refuseSpendingWhileInDebt", () => {
	it("refuses the spending of a player in debt and tells them the debt to repay", () => {
		const response: CrowniclesPacket[] = [];

		expect(refuseSpendingWhileInDebt(withDebt(4200), response)).toBe(true);
		expect(response).toEqual([expect.any(ErrorMoneyFrozenByDebtPacket)]);
		expect(response[0]).toMatchObject({ debt: 4200 });
	});

	it("lets a player without debt spend", () => {
		const response: CrowniclesPacket[] = [];

		expect(refuseSpendingWhileInDebt(withDebt(0), response)).toBe(false);
		expect(response).toEqual([]);
	});
});

describe("tellMoneyFrozenByDebt", () => {
	it("tells the debt when the safety net of the spending threw", () => {
		const response: CrowniclesPacket[] = [];

		expect(tellMoneyFrozenByDebt(new MoneyFrozenByDebtError(1, 300), response)).toBe(true);
		expect(response[0]).toMatchObject({ debt: 300 });
	});

	it("leaves the other errors to the internal error", () => {
		const response: CrowniclesPacket[] = [];

		expect(tellMoneyFrozenByDebt(new Error("database down"), response)).toBe(false);
		expect(response).toEqual([]);
	});
});
