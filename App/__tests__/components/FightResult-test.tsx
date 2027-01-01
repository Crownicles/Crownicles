import {
	render, screen
} from "@testing-library/react-native";
import * as ReactNative from "react-native";
import {
	FightEnd, FightReward, MonsterReward
} from "ws-packets/src/objects/Fight";
import { FightResult } from "@/src/components/FightResult";
import { Sounds } from "@/src/audio/Sounds";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (path: string): string => path, getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr",
	t: (key: string, options?: Record<string, unknown>): string => options ? `${key} ${JSON.stringify(options)}` : key,
	tArray: (key: string): string[] => [key]
} }));
jest.mock("@/src/collectors/EventOutcomeScreen", () => ({ usePlayerPseudo: (): string => "Aster" }));

const SELF = {
	isSelf: true, name: "Aster", finalEnergy: 479, maxEnergy: 1_606
};
const RIVAL = {
	isSelf: false, name: "Rival", finalEnergy: 0, maxEnergy: 1_679
};
const VICTORY: FightEnd = {
	winner: SELF, loser: RIVAL, draw: false, turns: 19
};
const DEFEAT: FightEnd = {
	winner: RIVAL, loser: SELF, draw: false, turns: 7
};
const OWN_RANKING = {
	isSelf: true, oldGlory: 400, newGlory: 412, oldLeagueId: 2, newLeagueId: 2
};
const RANKED: FightReward = {
	points: 30,
	money: 85,
	draw: false,
	won: true,
	player1: OWN_RANKING,
	player2: {
		isSelf: false, oldGlory: 500, newGlory: 488, oldLeagueId: 2, newLeagueId: 2
	}
};

async function renderResult(result: FightEnd, options: {
	reward?: FightReward; monsterReward?: MonsterReward; friendly?: boolean;
} = {}): Promise<void> {
	await render(<FightResult result={result} reward={options.reward ?? null} monsterReward={options.monsterReward ?? null} friendly={options.friendly ?? false} />);
}

function summary(kind: string, turns: number): string {
	return `app:battle.summary.${kind} ${JSON.stringify({
		opponent: "Rival", count: turns
	})}`;
}

describe("end of a fight", () => {
	const play = jest.spyOn(Sounds, "play").mockImplementation(() => undefined);

	beforeEach(() => play.mockClear());
	afterAll(() => jest.restoreAllMocks());

	it.each([
		[
			"victory",
			VICTORY,
			19
		],
		[
			"defeat",
			DEFEAT,
			7
		],
		[
			"draw",
			{
				...VICTORY, draw: true, turns: 26
			},
			26
		]
	] as const)("tells a %s in one sentence, with its drawing and its sound", async (verdict, result, turns) => {
		await renderResult(result);
		expect(screen.getByText("app:battle.finished")).toBeTruthy();
		expect(screen.getByRole("header", { name: `app:arena.${verdict}` })).toBeTruthy();
		expect(screen.getByText(summary(verdict, turns))).toBeTruthy();
		expect(screen.getByTestId(`fight-verdict-${verdict}`, { includeHiddenElements: true })).toBeTruthy();
		expect(screen.queryByTestId(`fight-verdict-${verdict}`)).toBeNull();
		expect(play).toHaveBeenCalledWith(verdict);
	});

	it("says a defeat came from not playing in time, instead of the usual sentence", async () => {
		await renderResult({
			...DEFEAT, outOfTime: true
		});
		expect(screen.getByText("app:battle.summary.outOfTime")).toBeTruthy();
		expect(screen.queryByText(summary("defeat", 7))).toBeNull();
	});

	it("never speaks of the time after a victory or a draw", async () => {
		await renderResult({
			...VICTORY, outOfTime: true
		});
		await renderResult({
			...VICTORY, draw: true, outOfTime: true
		});
		expect(screen.queryByText("app:battle.summary.outOfTime")).toBeNull();
	});

	it("lists the gains of a ranked fight, with where the glory and the league stand", async () => {
		await renderResult(VICTORY, { reward: RANKED });
		expect(screen.getByText("+12")).toBeTruthy();
		expect(screen.getByText("+85")).toBeTruthy();
		expect(screen.getByText("+30")).toBeTruthy();
		expect(screen.getByText(/app:arena\.gloryChange \{"before":"400","after":"412"\}.*leagues\.2/u)).toBeTruthy();
	});

	it("tells a glory that did not move", async () => {
		await renderResult({
			...VICTORY, draw: true
		}, { reward: {
			...RANKED,
			player1: {
				...OWN_RANKING, newGlory: 400
			}
		} });
		expect(screen.getByText("0")).toBeTruthy();
	});

	it("puts the player first among the energies, whoever won", async () => {
		await renderResult(DEFEAT);
		expect(screen.getAllByText(/^(app:arena\.you|Rival)$/u).map(name => name.props.children)).toEqual(["app:arena.you", "Rival"]);
		expect(screen.getByText(/formats\.progress \{"value":479,"max":1606\}/u)).toBeTruthy();
	});

	it("keeps what a blessing, a pet and a king guard add", async () => {
		await renderResult(VICTORY, { reward: {
			points: 35,
			money: 42,
			moneyBlessingBonus: 7,
			draw: false,
			won: true,
			petLoveChange: {
				loveChange: 2, reactionType: "loveGain", petId: 1, petSex: "f", petNickname: "Milo"
			}
		} });
		expect(screen.getByText("app:arena.kingGuardNoGlory")).toBeTruthy();
		expect(screen.queryByText("app:arena.glory")).toBeNull();
		expect(screen.getByText(/blessingBonus/u)).toBeTruthy();
		expect(screen.getByText(/app:arena\.petLove/u)).toBeTruthy();
	});

	it("says nothing of a pet whose love is already full", async () => {
		await renderResult(VICTORY, { reward: {
			points: 1,
			money: 1,
			draw: false,
			won: true,
			petLoveChange: {
				loveChange: 0, reactionType: "loveGain", petId: 1, petSex: "f", petNickname: "Milo"
			}
		} });
		expect(screen.queryByText(/app:arena\.petLove/u)).toBeNull();
	});

	it("says a friendly fight had no consequence", async () => {
		await renderResult(VICTORY, { friendly: true });
		expect(screen.getByText("app:arena.friendlyNoConsequence")).toBeTruthy();
	});

	it("lists what an island boss left and how the pet reacted", async () => {
		await renderResult(VICTORY, { monsterReward: {
			money: 120,
			moneyBlessingBonus: 20,
			experience: 340,
			guildXp: 0,
			guildPoints: 15,
			materialLoot: [
				{
					materialId: 54, quantity: 3
				}
			],
			petReaction: {
				reactionType: "loveGain", loveDelta: 1, petId: 1, petSex: "f", petNickname: "Milo"
			}
		} as MonsterReward });
		for (const amount of [
			"+100",
			"+20",
			"+340",
			"+15",
			"+3"
		]) {
			expect(screen.getByText(amount)).toBeTruthy();
		}
		expect(screen.getByText(/petReactions\.loveGain/u)).toBeTruthy();
	});

	it("gives the row to the recipe a boss taught, and keeps what it is under it", async () => {
		await renderResult(VICTORY, { monsterReward: {
			money: 0,
			experience: 0,
			guildXp: 0,
			guildPoints: 0,
			discoveredRecipe: {
				recipeId: "potion_time_speedup_6", recipeType: "potion", level: 6
			}
		} as MonsterReward });
		const page = JSON.stringify(screen.toJSON());
		const recipe = page.indexOf("models:cooking.recipeDisplay");
		expect(recipe).toBeGreaterThan(-1);
		expect(recipe).toBeLessThan(page.indexOf("app:adventure.witch.fields.recipe"));
	});

	it("moves the words under the drawing for a very large text, so none is cut", async () => {
		ReactNative.Dimensions.set({ window: {
			...ReactNative.Dimensions.get("window"), fontScale: 2
		} });
		await renderResult(VICTORY);
		const heading = screen.getByTestId("fight-result-heading");
		expect(ReactNative.StyleSheet.flatten(heading.props.style).flexDirection).toBe("column-reverse");
	});
});
