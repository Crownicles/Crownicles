import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import {
	TestAiCall, TestAiCalls
} from "../../../../core/testCommands/ai/TestAiCall";
import {
	getBudgetStart, getRemainingBudget, toDollars
} from "../../../../core/testCommands/ai/TestAiBudget";
import { botConfig } from "../../../../bootstrap";
import { KeycloakUtils } from "../../../../../../Lib/src/keycloak/KeycloakUtils";
import { loadKeycloakConfig } from "../../../../core/testCommands/KeycloakConfigLoader";

export const commandInfo: ITestCommand = {
	name: "aicosts",
	aliases: ["aibudget"],
	description: "Affiche le coût réel des demandes /ai du mois, par testeur et par modèle, et le budget qu'il vous reste"
};

type Spending = {
	calls: number;
	microDollars: number;
};

function formatDollars(dollars: number): string {
	return `${dollars.toFixed(3)} $`;
}

/**
 * Spendings of the calls grouped by a key, the highest first
 */
function groupSpendings(calls: TestAiCall[], getKey: (call: TestAiCall) => string): [string, Spending][] {
	const spendings = new Map<string, Spending>();
	for (const call of calls) {
		const spending = spendings.get(getKey(call)) ?? {
			calls: 0, microDollars: 0
		};
		spending.calls++;
		spending.microDollars += call.costMicroDollars;
		spendings.set(getKey(call), spending);
	}
	return [...spendings].sort(([, first], [, second]) => second.microDollars - first.microDollars);
}

/**
 * Pseudo of each tester, when this server can ask Keycloak
 */
async function getNames(keycloakIds: string[]): Promise<Map<string, string>> {
	const keycloakConfig = loadKeycloakConfig();
	const answer = keycloakConfig ? await KeycloakUtils.getUsersFromIds(keycloakConfig, keycloakIds) : null;
	const users = !answer || answer.isError ? [] : answer.payload.users;
	return new Map(users.flatMap(user => user ? [[user.id, user.attributes.gameUsername[0]]] : []));
}

function formatSpending(label: string, {
	calls, microDollars
}: Spending): string {
	return `- ${label} : ${formatDollars(toDollars(microDollars))} (${calls} appel${calls > 1 ? "s" : ""})`;
}

/**
 * Show what /ai cost this month
 */
const aiCostsTestCommand: ExecuteTestCommandLike = async player => {
	const calls = await TestAiCalls.getSince(getBudgetStart());
	const testers = groupSpendings(calls, call => call.keycloakId);
	const names = await getNames(testers.map(([keycloakId]) => keycloakId));
	const ownSpending = toDollars(new Map(testers).get(player.keycloakId)?.microDollars ?? 0);
	const total = calls.reduce((sum, call) => sum + call.costMicroDollars, 0);
	return [
		`**Votre budget** : ${formatDollars(getRemainingBudget(ownSpending))} restants sur ${formatDollars(botConfig.AI_MONTHLY_BUDGET)} ce mois-ci`,
		`**Total du mois** : ${formatDollars(toDollars(total))}`,
		"**Par testeur**",
		...testers.map(([keycloakId, spending]) => formatSpending(names.get(keycloakId) ?? keycloakId.slice(0, 8), spending)),
		"**Par modèle**",
		...groupSpendings(calls, call => call.model).map(([model, spending]) => formatSpending(model, spending))
	].join("\n");
};

commandInfo.execute = aiCostsTestCommand;
