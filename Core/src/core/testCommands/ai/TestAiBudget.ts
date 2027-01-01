import { botConfig } from "../../../bootstrap";
import { TestAiCalls } from "./TestAiCall";

const MICRO_DOLLARS = 1_000_000;

export function toDollars(microDollars: number): number {
	return microDollars / MICRO_DOLLARS;
}

/**
 * Start of the current month, when every budget starts again
 */
export function getBudgetStart(): Date {
	const now = new Date();
	return new Date(now.getFullYear(), now.getMonth(), 1);
}

/**
 * What a tester spent this month with /ai, in dollars
 */
export async function getMonthlySpending(keycloakId: string): Promise<number> {
	return toDollars(await TestAiCalls.getCostSince(keycloakId, getBudgetStart()));
}

/**
 * What a tester can still spend this month, in dollars
 */
export function getRemainingBudget(spending: number): number {
	return Math.max(0, botConfig.AI_MONTHLY_BUDGET - spending);
}
