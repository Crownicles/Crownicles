/**
 * Thrown when a player in debt at the notary spends money: their money is frozen until the debt is repaid.
 * Every screen spending money checks the debt first, this error is only the safety net of {@link Player.spendMoney}
 */
export class MoneyFrozenByDebtError extends Error {
	readonly debt: number;

	constructor(playerId: number, debt: number) {
		// Stryker disable next-line StringLiteral: the message only identifies the error in the logs
		super(`Player ${playerId} cannot spend money while owing a debt of ${debt}`);

		// Stryker disable next-line StringLiteral: the name only identifies the error in the logs
		this.name = "MoneyFrozenByDebtError";
		this.debt = debt;
	}
}
