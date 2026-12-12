/**
 * Thrown when a player in debt at the notary spends money: their money is frozen until the debt is repaid.
 * Every screen spending money checks the debt first, this error is only the safety net of {@link Player.spendMoney}
 */
export class MoneyFrozenByDebtError extends Error {
	readonly debt: number;

	constructor(playerId: number, debt: number) {
		super(`Player ${playerId} cannot spend money while owing a debt of ${debt}`);
		this.name = "MoneyFrozenByDebtError";
		this.debt = debt;
	}
}
