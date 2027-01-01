import type { ReactElement } from "react";
import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import {
	Image, Platform
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	BIG_EVENT_DATA_KINDS, BIG_EVENT_REACTION_KINDS, GENERIC_REACTION_KINDS,
	REPORT_COLLECTOR_DATA_KINDS, REPORT_COLLECTOR_REACTION_KINDS,
	SMALL_EVENT_DATA_KINDS, SMALL_EVENT_REACTION_KINDS, CITY_DATA_KINDS, CITY_REACTION_KINDS,
	SHOP_DATA_KINDS, SHOP_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { ReportBigEventResultRes } from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import {
	SmallEventWitchResultRes, WITCH_OUTCOMES
} from "ws-packets/src/fromServer/smallEvents/SmallEventWitchResultRes";
import {
	AdventureCollector, LotteryOutcome, TokenOutcome, WitchOutcome
} from "@/src/collectors/AdventureCollector";
import { BigEventOutcome } from "@/src/collectors/BigEventOutcome";
import { CityMenu } from "@/src/collectors/CityCollector";
import { PveFightOutcomeScreen } from "@/src/collectors/PveFightCollector";
import { PVE_FIGHT_OUTCOMES } from "@/src/collectors/ReportEventStore";
import { ADVENTURE_MISSIONS } from "@/src/navigation/AdventureTools";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
	useFocusEffect: jest.fn(),
	useRouter: () => ({
		push: mockPush, navigate: mockNavigate
	})
}));

jest.mock("@/src/onboarding/Contest", () => ({
	useContest: (): null => null
}));

jest.mock("@/src/store/AppState", () => require("@/src/testing/fakeAppState").fakeAppState.hooks);

jest.mock("@/src/AppIcons", () => ({
	AppIcons: {
		getIconOrNull: (): null => null,
		getIcon: (): string => ""
	}
}));

jest.mock("@/src/collectors/CollectorLabels", () => ({
	collectorDescription: (): string => "small-event-description",
	collectorTitle: (): string => "small-event-title",
	itemDisplayName: (): string => "offered-item",
	itemIconPath: (): null => null,
	isChoosable: (): boolean => true,
	isEventPrompt: (data: { type: string }): boolean => data.type.startsWith("smallEvent") || data.type.startsWith("bigEvent"),
	eventPromptIcon: (): undefined => undefined,
	reactionLabel: (reaction: {
		type: string; data: { name?: string };
	}): string => reaction.data.name ?? reaction.type
}));

jest.mock("@/src/translations/i18n", () => ({
	i18n: {
		t: (key: string): string => key,
		tArray: (): string[] => []
	}
}));

jest.mock("@/src/store/usePlayerProfile", () => ({
	usePlayerProfile: (): object => ({
		status: "ready", data: { pseudo: "Drapht" }
	})
}));

const mockMapState = jest.fn();
jest.mock("@/src/store/useGameQuery", () => ({
	useGameQuery: (): unknown => mockMapState()
}));

const MAP_IMAGE_URL = "https://crownicles.com/map-fr.jpg";

function destinationCollector(): ReactionCollectorCreation {
	return {
		id: "destination",
		endTime: Date.now() + 60_000,
		data: {
			type: REPORT_COLLECTOR_DATA_KINDS.DESTINATION, data: {}
		},
		reactions: [
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.DESTINATION,
				data: {
					mapId: 2, mapTypeId: "fo", tripDurationMinutes: 60, biomes: ["forest"]
				}
			},
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.DESTINATION,
				data: {
					mapId: 3, mapTypeId: "mo", tripDurationMinutes: 90, biomes: ["mountain"]
				}
			}
		]
	};
}

function smallEvent(): ReactionCollectorCreation {
	return {
		id: "small-event",
		endTime: Date.now() + 60_000,
		data: {
			type: SMALL_EVENT_DATA_KINDS.ALTAR,
			data: {
				poolAmount: 10, poolThreshold: 100, stonesVibrating: false
			}
		},
		reactions: [
			{
				type: SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE,
				data: { amount: 5 }
			}
		]
	};
}

function bigEventOutcome(): ReportBigEventResultRes {
	return {
		eventId: 19,
		possibilityId: "cook",
		outcomeId: "success",
		score: 15,
		experience: 10,
		effect: {
			name: "slowed", time: 15
		},
		health: -3,
		money: 20,
		energy: -2,
		gems: 1,
		tokens: 0
	};
}

function confirmationCollector(id: string, data: ReactionCollectorCreation["data"]): ReactionCollectorCreation {
	return {
		id,
		endTime: Date.now() + 60_000,
		data,
		reactions: [
			{
				type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
			},
			{
				type: GENERIC_REACTION_KINDS.REFUSE, data: {}
			}
		]
	};
}

async function chooseFirstCollectorChoice(
	scenario: CollectorScenario,
	onChoose: jest.Mock
): Promise<void> {
	await render(<AdventureCollector collector={scenario.collector()} onChoose={onChoose} submitting={false} />);
	scenario.assertView();
	await fireEvent.press(screen.getByText(scenario.choiceText));
	expect(onChoose).toHaveBeenCalledWith(scenario.expectedIndex ?? 0);
}

async function continueOutcome(
	renderOutcome: (onContinue: jest.Mock) => ReactElement,
	continueText: string,
	assertView: () => void
): Promise<void> {
	const onContinue = jest.fn();
	await render(renderOutcome(onContinue));
	assertView();
	await fireEvent.press(screen.getByText(continueText));
	expect(onContinue).toHaveBeenCalledTimes(1);
}

type CollectorScenario = {
	name: string;
	collector: () => ReactionCollectorCreation;
	choiceText: string;
	assertView: () => void;
	expectedIndex?: number;
};

function cityCollector(): ReactionCollectorCreation {
	return {
		id: "city",
		endTime: Date.now() + 60_000,
		data: {
			type: CITY_DATA_KINDS.CITY,
			data: {
				mapTypeId: "ci",
				mapLocationId: 10,
				availableServices: ["blacksmith", "bossArchivist"],
				snapshot: {
					home: {
						owned: {
							level: 3,
							bedHealthRegeneration: 12,
							gardenPlots: 0,
							hasBed: true,
							hasChest: false,
							hasGarden: false,
							hasCooking: false,
							hasUpgradeStation: false,
							upgradeableItemCount: 0
						}
					},
					shops: [
						{
							shopId: "generalShop", isEmpty: true
						}
					],
					guildFoodShop: {
						guildName: "Les tests",
						playerMoney: 0,
						treasury: 0,
						food: {
							common: 0, herbivorous: 0, carnivorous: 0, ultimate: 0
						},
						foodCaps: [
							150,
							90,
							90,
							30
						],
						foodPrices: [
							20,
							250,
							250,
							600
						],
						maxBuyableFood: [
							0,
							0,
							0,
							0
						],
						maxFoodCosts: [
							0,
							0,
							0,
							0
						],
						canUseShop: true
					}
				}
			}
		},
		reactions: [
			{
				type: CITY_REACTION_KINDS.EXIT, data: {}
			},
			{
				type: CITY_REACTION_KINDS.HOME_MENU, data: {}
			},
			{
				type: CITY_REACTION_KINDS.BLACKSMITH_MENU, data: {}
			},
			{
				type: GENERIC_REACTION_KINDS.REFUSE, data: {}
			}
		]
	};
}

function cityHomePurchase(price = 950, canBuy = true): ReactionCollectorCreation {
	const collector = cityCollector();
	if (collector.data.type !== CITY_DATA_KINDS.CITY) {
		throw new Error("Expected a city collector fixture");
	}
	const cityData = collector.data.data;
	collector.data = {
		type: CITY_DATA_KINDS.CITY,
		data: {
			...cityData,
			snapshot: {
				...cityData.snapshot,
				home: { manage: {
					newPrice: price, currentMoney: 2_000, canBuy
				} }
			}
		}
	};
	collector.reactions.splice(1, 0, {
		type: CITY_REACTION_KINDS.BUY_HOME, data: {}
	});
	return collector;
}

/** A city with one inn serving a meal and a room, possibly still waiting to serve them again. */
function cityInn(innCooldowns?: {
	mealAvailableAt?: number; roomAvailableAt?: number;
}): ReactionCollectorCreation {
	const collector = cityCollector();
	if (collector.data.type !== CITY_DATA_KINDS.CITY) {
		throw new Error("Expected a city collector fixture");
	}
	collector.data.data.snapshot = {
		...collector.data.data.snapshot, inns: [{ innId: "goldenInn" }], ...innCooldowns ? { innCooldowns } : {}
	};
	collector.reactions.splice(1, 0,
		{
			type: CITY_REACTION_KINDS.INN_MEAL,
			data: {
				innId: "goldenInn", mealId: "soup", price: 20, energy: 40
			}
		},
		{
			type: CITY_REACTION_KINDS.INN_ROOM,
			data: {
				innId: "goldenInn", roomId: "suite", price: 50, health: 60
			}
		});
	return collector;
}

/** A shop selling one item, closed by the reaction right after it. */
function shopCollector(id: string, data: {
	availableCurrency: number; shopId?: string;
}, item: {
	shopItemId: number; shopCategoryId: string;
}): ReactionCollectorCreation {
	return {
		id,
		endTime: Date.now() + 60_000,
		data: {
			type: SHOP_DATA_KINDS.COLLECTOR,
			data: {
				currency: "gem", ...data
			}
		},
		reactions: [
			{
				type: SHOP_REACTION_KINDS.ITEM,
				data: {
					...item, amount: 1, price: 3
				}
			},
			{
				type: SHOP_REACTION_KINDS.CLOSE, data: {}
			}
		]
	};
}

const VETERINARIAN_TREATMENT = {
	shopItemId: 14, shopCategoryId: "services"
};

function merchantCollector(): ReactionCollectorCreation {
	return {
		id: "merchant",
		endTime: Date.now() + 60_000,
		data: {
			type: REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT,
			data: {
				pricePerToken: 375, playerMoney: 2_000, playerTokens: 0, amounts: [1, 5], maxDaily: 10, maxWeekly: 30
			}
		},
		reactions: [
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY, data: { amount: 1 }
			},
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY, data: { amount: 5 }
			},
			{
				type: GENERIC_REACTION_KINDS.REFUSE, data: {}
			}
		]
	};
}

function bigEventWithEnd(): ReactionCollectorCreation {
	return {
		id: "big-event",
		endTime: Date.now() + 60_000,
		data: {
			type: BIG_EVENT_DATA_KINDS.COLLECTOR, data: { eventId: 18 }
		},
		reactions: [
			{
				type: BIG_EVENT_REACTION_KINDS.POSSIBILITY, data: { name: "end" }
			},
			{
				type: BIG_EVENT_REACTION_KINDS.POSSIBILITY, data: { name: "search" }
			}
		]
	};
}

const collectorScenarios: CollectorScenario[] = [
	{
		name: "renders the city menu in the adventure tab and submits its indexed choice",
		collector: cityCollector,
		choiceText: "app:city.resumeRoad",
		assertView: () => {
			expect(screen.getByText("app:city.titles.eyebrow")).toBeTruthy();
			expect(screen.getByText("app:city.titles.housing")).toBeTruthy();
			expect(screen.getByText("app:city.titles.services")).toBeTruthy();
			expect(screen.getByText("commands:report.city.bossArchivist.serviceTitle")).toBeTruthy();
			expect(screen.getByText("commands:report.city.shops.generalShop.label")).toBeTruthy();
			expect(screen.getByText("commands:report.city.shopEmptyDescription")).toBeTruthy();
			expect(screen.getByText("commands:report.city.guildFoodShop.label")).toBeTruthy();
			expect(screen.getByText("app:map.title")).toBeTruthy();
			expect(screen.getByText("app:adventure.journal.title")).toBeTruthy();
			expect(screen.getByText("app:profile.titles.missions")).toBeTruthy();
			expect(screen.queryByText("commands:report.city.reactions.stay.label")).toBeNull();
			expect(screen.queryByText("app:collector.timeLeft")).toBeNull();
		}
	},
	{
		name: "tells a mini-event as a journal entry and submits its indexed choice",
		collector: smallEvent,
		choiceText: SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE,
		assertView: () => {
			expect(screen.getByText("app:adventure.ownJournal")).toBeTruthy();
			expect(screen.getByText("small-event-description")).toBeTruthy();
			expect(screen.queryByText("small-event-title")).toBeNull();
		}
	},
	{
		name: "tells the PVE island invitation with the Discord text before its choices",
		collector: () => confirmationCollector("pve-island", {
			type: SMALL_EVENT_DATA_KINDS.PVE_ISLAND,
			data: {
				price: 0,
				energy: {
					current: 80, max: 100
				}
			}
		}),
		choiceText: GENERIC_REACTION_KINDS.ACCEPT,
		assertView: () => {
			expect(screen.getByText("app:adventure.ownJournal")).toBeTruthy();
			expect(screen.getByText("small-event-description")).toBeTruthy();
		}
	},
	{
		name: "keeps the end possibility out of the choice list without shifting big-event indexes",
		collector: bigEventWithEnd,
		choiceText: "search",
		expectedIndex: 1,
		assertView: () => {
			expect(screen.queryByText("end")).toBeNull();
		}
	},
	{
		name: "lets the player skip the countdown of a big event by answering its end possibility at once",
		collector: bigEventWithEnd,
		choiceText: "app:collector.skipCountdown",
		expectedIndex: 0,
		assertView: () => {
			expect(screen.getByTestId("collector-skip-countdown")).toBeTruthy();
		}
	},
	{
		name: "shows the item and price offered by a travelling merchant",
		collector: () => confirmationCollector("small-event-shop", {
			type: SMALL_EVENT_DATA_KINDS.SHOP,
			data: {
				item: {
					id: 7,
					rarity: 1,
					itemCategory: 0,
					itemLevel: 2,
					attack: {
						baseValue: 1, upgradeValue: 2, maxValue: 3
					},
					defense: {
						baseValue: 1, upgradeValue: 2, maxValue: 3
					},
					speed: {
						baseValue: 1, upgradeValue: 2, maxValue: 3
					}
				},
				price: 200
			}
		}),
		choiceText: "app:city.shop.buyItem",
		assertView: () => {
			expect(screen.getByText("small-event-description")).toBeTruthy();
			expect(screen.getByText("offered-item")).toBeTruthy();
			expect(screen.getByText("app:collector.shop.fields.price")).toBeTruthy();
		}
	},
	{
		name: "lets the player walk past a travelling merchant without buying",
		collector: () => confirmationCollector("recipe-shop-refused", {
			type: SMALL_EVENT_DATA_KINDS.RECIPE_SHOP,
			data: {
				source: "farmer",
				recipe: {
					recipeId: "healthPotion", level: 2, recipeType: "POTION_HEALTH"
				},
				recipeCost: 300
			}
		}),
		choiceText: "app:collector.shop.refuse",
		expectedIndex: 1,
		assertView: () => {
			expect(screen.getByText("app:city.shop.buyItem")).toBeTruthy();
		}
	},
	{
		name: "shows the recipe and price offered during travel",
		collector: () => confirmationCollector("recipe-shop", {
			type: SMALL_EVENT_DATA_KINDS.RECIPE_SHOP,
			data: {
				source: "farmer",
				recipe: {
					recipeId: "healthPotion", level: 2, recipeType: "POTION_HEALTH"
				},
				recipeCost: 300
			}
		}),
		choiceText: "app:city.shop.buyItem",
		assertView: () => {
			expect(screen.getByText("app:adventure.ownJournal")).toBeTruthy();
			expect(screen.getByText("small-event-description")).toBeTruthy();
		}
	},
	{
		name: "renders the confirmation before spending travel tokens",
		collector: () => confirmationCollector("use-tokens", {
			type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
			data: {
				cost: 2, playerTokens: 5
			}
		}),
		choiceText: "app:adventure.tokens.use.confirm",
		assertView: () => {
			expect(screen.getByText("app:adventure.tokens.use.title")).toBeTruthy();
			expect(screen.getByText("app:adventure.tokens.use.description")).toBeTruthy();
			expect(screen.queryByText("app:adventure.tokens.fields.currentBalance")).toBeNull();
		}
	}
];

type OutcomeScenario = {
	name: string;
	renderOutcome: (onContinue: jest.Mock) => ReactElement;
	continueText: string;
	assertView: () => void;
};

const outcomeScenarios: OutcomeScenario[] = [
	{
		name: "shows the consequence and discovered recipe after a witch choice",
		renderOutcome: onContinue => <WitchOutcome
			outcome={{
				ingredientId: "greenApple",
				isIngredient: true,
				forceEffect: true,
				effectId: "sick",
				timeLostMinutes: 15,
				lifeLoss: 10,
				outcome: WITCH_OUTCOMES.POTION,
				discoveredRecipe: {
					recipeId: "healthPotion", level: 2, recipeType: "POTION_HEALTH"
				}
			} as SmallEventWitchResultRes}
			onContinue={onContinue}
		/>,
		continueText: "app:adventure.smallEvent.continue",
		assertView: () => {
			expect(screen.getByText(/smallEvents:witch\.witchEventResults\.ingredientIntros smallEvents:witch\.witchEventResults\.outcomes\.1/)).toBeTruthy();
			expect(screen.getByText(/commands:report\.city\.homes\.cooking\.recipeDiscovered/)).toBeTruthy();
			expect(screen.getByText("app:adventure.witch.fields.effect")).toBeTruthy();
			expect(screen.getByText("app:adventure.witch.fields.recipe")).toBeTruthy();
			expect(screen.getByText("app:adventure.event.fields.timeLost")).toBeTruthy();
		}
	},
	{
		name: "shows a big-event outcome before the player continues",
		renderOutcome: onContinue => <BigEventOutcome outcome={bigEventOutcome()} onContinue={onContinue} />,
		continueText: "app:adventure.event.continue",
		assertView: () => {
			expect(screen.getByText("app:adventure.ownJournal")).toBeTruthy();
			expect(screen.getByText("events:19.possibilities.cook.outcomes.success")).toBeTruthy();
			expect(screen.getByText("app:adventure.event.fields.money")).toBeTruthy();
			expect(screen.getByText("+20")).toBeTruthy();
			expect(screen.getByText("app:adventure.event.fields.timeLost")).toBeTruthy();
		}
	},
	{
		name: "leaves out the effects section when a big event changed nothing for the player",
		renderOutcome: onContinue => <BigEventOutcome
			outcome={{
				...bigEventOutcome(), score: 0, experience: 0, health: 0, money: 0, energy: 0, gems: 0, tokens: 0, effect: undefined
			}}
			onContinue={onContinue}
		/>,
		continueText: "app:adventure.event.continue",
		assertView: () => {
			expect(screen.queryByTestId("event-effect")).toBeNull();
		}
	},
	{
		name: "shows a token purchase result before returning to the journey",
		renderOutcome: onContinue => <TokenOutcome outcome={{
			kind: "bought", packet: { amount: 5 }
		}} onContinue={onContinue} />,
		continueText: "app:adventure.tokens.continue",
		assertView: () => {
			expect(screen.getByText("commands:report.tokenMerchant.boughtTitle")).toBeTruthy();
			expect(screen.getByText("commands:report.tokenMerchant.boughtDescription")).toBeTruthy();
			expect(screen.getByText("app:adventure.event.fields.tokens")).toBeTruthy();
		}
	},
	{
		name: "sends the player back on the road with ways to earn tokens once the merchant has sold out",
		renderOutcome: onContinue => <TokenOutcome outcome={{
			kind: "tooMuch", packet: {}
		}} onContinue={onContinue} />,
		continueText: "app:adventure.tokens.away.continue",
		assertView: () => {
			expect(screen.getByText("app:adventure.tokens.away.title")).toBeTruthy();
			expect(screen.getByText("app:adventure.tokens.away.dailyGift")).toBeTruthy();
			expect(screen.getByText("app:adventure.tokens.away.expeditions")).toBeTruthy();
		}
	},
	{
		name: "says when tokens can be bought again once the server tells it",
		renderOutcome: onContinue => <TokenOutcome outcome={{
			kind: "tooMuch", packet: { nextPurchaseAt: Date.now() + 3_600_000 }
		}} onContinue={onContinue} />,
		continueText: "app:adventure.tokens.away.continue",
		assertView: () => {
			expect(screen.getByText("app:adventure.tokens.away.descriptionUntil")).toBeTruthy();
			expect(screen.queryByText("app:adventure.tokens.away.description")).toBeNull();
		}
	},
	{
		name: "shows the reward and the lost time sent by the lottery",
		renderOutcome: onContinue => <LotteryOutcome
			outcome={{
				kind: "win",
				packet: {
					lostTime: 15, winAmount: 40, winReward: "money", level: "medium"
				}
			}}
			onContinue={onContinue}
		/>,
		continueText: "app:adventure.smallEvent.continue",
		assertView: () => {
			expect(screen.getByText("smallEvents:lottery.medium.successsmallEvents:lottery.rewardTypeText.money")).toBeTruthy();
			expect(screen.getByText("app:adventure.lottery.rewards.money")).toBeTruthy();
			expect(screen.getByText("+40")).toBeTruthy();
		}
	}
];

describe("AdventureCollector", () => {
	it.each(collectorScenarios)("$name", async scenario => {
		await chooseFirstCollectorChoice(scenario, jest.fn());
	});

	it("names the materials before reinforcing the sail with them", async () => {
		const onChoose = jest.fn();
		const collector = confirmationCollector("reinforce-sail", {
			type: REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL,
			data: {
				damage: "tear",
				materials: [
					{
						materialId: 12, quantity: 2
					}
				]
			}
		});
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);
		expect(screen.getByText("commands:report.reinforceSail.offerDescription")).toBeTruthy();
		expect(screen.getByText(/models:materials\.12/)).toBeTruthy();

		await fireEvent.press(screen.getByRole("button", { name: "commands:report.reinforceSail.button" }));
		expect(onChoose).toHaveBeenLastCalledWith(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT));
		await fireEvent.press(screen.getByText("app:adventure.tokens.use.cancel"));
		expect(onChoose).toHaveBeenLastCalledWith(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE));
	});

	it("never writes limits an older server does not tell", async () => {
		const collector = merchantCollector();
		if (collector.data.type === REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT) {
			delete collector.data.data.maxDaily;
		}
		await render(<AdventureCollector collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(screen.getByText("app:adventure.tokens.merchant.description")).toBeTruthy();
		expect(screen.queryByText("app:adventure.tokens.merchant.limits")).toBeNull();
	});

	it("buys the token bundle the player picked, once", async () => {
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={merchantCollector()} onChoose={onChoose} submitting={false} />);

		expect(screen.getByText("app:adventure.tokens.merchant.title")).toBeTruthy();
		expect(screen.getByText("app:adventure.tokens.merchant.limits")).toBeTruthy();
		expect(screen.getByText("app:collector.timeLeft")).toBeTruthy();
		await fireEvent.press(screen.getByTestId("token-bundle-5"));
		expect(onChoose).not.toHaveBeenCalled();
		expect(screen.getByText("app:city.shop.fields.after")).toBeTruthy();

		await fireEvent.press(screen.getByText("app:city.shop.buyFor"));
		await fireEvent.press(screen.getByText("app:city.shop.buyFor"));
		expect(onChoose).toHaveBeenCalledTimes(1);
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("locks a token bundle the purse cannot pay for", async () => {
		const collector = merchantCollector();
		if (collector.data.type === REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT) {
			collector.data.data.playerMoney = 400;
		}
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByTestId("token-bundle-5"));
		expect(screen.getByText("app:city.locks.missingMoney")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:city.shop.buyFor"));
		expect(onChoose).not.toHaveBeenCalled();
	});

	it.each([
		{
			case: "the player lives here", snapshot: {}, first: "app:city.titles.housing"
		},
		{
			case: "the player owns nothing here", snapshot: { home: {} }, first: "app:city.titles.services"
		},
		{
			case: "a debt waits at the notary's",
			snapshot: {
				home: {},
				notaryDebt: {
					debt: 500, playerMoney: 0
				}
			},
			first: "app:city.titles.housing"
		}
	])("opens the city on what matters most when $case", async ({
		snapshot, first
	}) => {
		const collector = cityCollector();
		Object.assign((collector.data.data as { snapshot: object }).snapshot, snapshot);
		await render(<AdventureCollector collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(screen.getAllByText(/^app:city\.titles\.(housing|services|shops|guild)$/)[0].props.children).toEqual(expect.stringContaining(first));
	});

	it("opens the missions from the city's tools, without answering the city", async () => {
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={cityCollector()} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByText("app:profile.titles.missions"));
		expect(mockNavigate).toHaveBeenCalledWith(ADVENTURE_MISSIONS);
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("opens a city top-level menu locally before submitting a nested action", async () => {
		const onChoose = jest.fn();
		const collector = cityCollector();
		collector.reactions.splice(2, 0, {
			type: CITY_REACTION_KINDS.HOME_BED, data: {}
		});
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByText("app:city.labels.home"));
		expect(onChoose).not.toHaveBeenCalled();
		expect(screen.getByText("app:city.titles.homeServices")).toBeTruthy();

		await fireEvent.press(screen.getByText("app:city.labels.bed"));
		expect(onChoose).not.toHaveBeenCalled();
		expect(screen.getByText("app:city.titles.actions")).toBeTruthy();

		await fireEvent.press(screen.getByText("commands:report.city.homes.bed.buttonLabel"));
		expect(onChoose).toHaveBeenCalledWith(2);
	});

	it.each([
		["commands:report.city.homes.chest.menuLabel", "chest"],
		["app:city.labels.cooking", "cooking"]
	])("opens %s independently of the expiring city collector", async (label, service) => {
		mockPush.mockClear();
		const onChoose = jest.fn();
		const collector = cityCollector();
		if (collector.data.type !== CITY_DATA_KINDS.CITY) {
			throw new Error("Expected city fixture");
		}
		const home = collector.data.data.snapshot?.home?.owned;
		if (!home) {
			throw new Error("Expected home fixture");
		}
		home.hasChest = true;
		home.hasCooking = true;
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.labels.home"));
		await fireEvent.press(screen.getByText(label));
		expect(mockPush).toHaveBeenCalledWith({
			pathname: "/home/[service]", params: { service }
		});
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("confirms a paid city action inside its own row", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		const onChoose = jest.fn();
		const collector = cityHomePurchase();
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		await fireEvent.press(screen.getByText(CITY_REACTION_KINDS.BUY_HOME));
		expect(onChoose).not.toHaveBeenCalled();

		await fireEvent.press(screen.getByText("app:collector.acceptWithPrice"));
		expect(screen.queryByText("app:collector.acceptWithPrice")).toBeNull();
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("waits for iOS to put a city confirmation away before sending it, so the celebration that answers is not lost behind it", async () => {
		jest.replaceProperty(Platform, "OS", "ios");
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={cityHomePurchase()} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		await fireEvent.press(screen.getByText(CITY_REACTION_KINDS.BUY_HOME));

		await fireEvent.press(screen.getByText("app:collector.acceptWithPrice"));
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("puts an inn confirmation away once the meal is confirmed, and sends it", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		const onChoose = jest.fn();
		await render(<CityMenu collector={cityInn()} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.labels.inn"));
		await fireEvent.press(screen.getByText("commands:report.city.inns.meals.soup"));
		expect(screen.getByText("app:collector.acceptWithPrice")).toBeTruthy();

		await fireEvent.press(screen.getByText("app:collector.acceptWithPrice"));
		expect(screen.queryByText("app:collector.acceptWithPrice")).toBeNull();
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("tells on the closed inn rows why a meal or a room must wait, and refuses them", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		const onChoose = jest.fn();
		const hour = 3_600_000;
		await render(<CityMenu collector={cityInn({
			mealAvailableAt: Date.now() + 3 * hour, roomAvailableAt: Date.now() + 5 * hour
		})} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.labels.inn"));
		expect(screen.getByText("app:city.locks.mealCooldown")).toBeTruthy();
		expect(screen.getByText("app:city.locks.roomCooldown")).toBeTruthy();

		await fireEvent.press(screen.getByText("commands:report.city.inns.meals.soup"));
		await fireEvent.press(screen.getByText("app:collector.acceptWithPrice"));
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("serves an inn meal again once the time Core sent has passed", async () => {
		await render(<CityMenu collector={cityInn({ mealAvailableAt: Date.now() - 1_000 })} onChoose={jest.fn()} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.labels.inn"));
		expect(screen.queryByText("app:city.locks.mealCooldown")).toBeNull();
	});

	it("submits the offer the unfolded row is showing after a refresh", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		const staleChoice = jest.fn();
		const refreshedChoice = jest.fn();
		await render(<CityMenu collector={cityHomePurchase()} onChoose={staleChoice} submitting={false} />);
		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		await fireEvent.press(screen.getByText(CITY_REACTION_KINDS.BUY_HOME));
		await screen.rerender(<CityMenu collector={cityHomePurchase(1_500)} onChoose={refreshedChoice} submitting={false} />);
		await fireEvent.press(screen.getByText("app:collector.acceptWithPrice"));
		expect(refreshedChoice).toHaveBeenCalledWith(1);
		expect(staleChoice).not.toHaveBeenCalled();
	});

	it("shows the next home upgrade greyed with the level it needs, instead of leaving it out", async () => {
		const collector = cityHomePurchase();
		if (collector.data.type !== CITY_DATA_KINDS.CITY) {
			throw new Error("Expected a city collector fixture");
		}
		collector.data.data.snapshot = {
			...collector.data.data.snapshot,
			home: { manage: {
				currentMoney: 2_000, requiredPlayerLevelForUpgrade: 70
			} }
		};
		collector.reactions = collector.reactions.filter(reaction => reaction.type !== CITY_REACTION_KINDS.BUY_HOME);
		await render(<CityMenu collector={collector} onChoose={jest.fn()} submitting={false} />);

		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		expect(screen.getByText("app:city.reactions.upgradeHome")).toBeTruthy();
		expect(screen.getByText("app:city.locks.playerLevel")).toBeTruthy();
	});

	it("says where the home stands in a city without it, and that an apartment here would open it", async () => {
		const collector = cityCollector();
		if (collector.data.type !== CITY_DATA_KINDS.CITY) {
			throw new Error("Expected a city collector fixture");
		}
		collector.data.data.snapshot = {
			...collector.data.data.snapshot,
			home: { elsewhere: {
				mapLocationId: 23, level: 2, hasCooking: true
			} },
			apartmentNotary: {
				forSale: {
					price: 9_000, canAfford: true
				},
				ownedApartments: [],
				ownedCount: 0,
				accumulatedRent: 0
			}
		};
		collector.reactions = collector.reactions.filter(reaction => reaction.type !== CITY_REACTION_KINDS.HOME_MENU);
		await render(<CityMenu collector={collector} onChoose={jest.fn()} submitting={false} />);

		expect(screen.getByText("app:city.labels.home")).toBeTruthy();
		expect(screen.getByText("app:city.locks.homeElsewhereApartment")).toBeTruthy();
	});

	it("tells on the notary's row that rent waits, so collecting it teaches what apartments earn", async () => {
		const collector = cityHomePurchase();
		if (collector.data.type !== CITY_DATA_KINDS.CITY) {
			throw new Error("Expected a city collector fixture");
		}
		collector.data.data.snapshot = {
			...collector.data.data.snapshot,
			apartmentNotary: {
				ownedApartments: [
					{
						apartmentId: 1, mapLocationId: 23, accumulatedRent: 424, isRented: true, canClaim: true
					}
				],
				ownedCount: 1,
				accumulatedRent: 424
			}
		};
		await render(<CityMenu collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(screen.getByText("app:city.subtitles.notaryRent")).toBeTruthy();
	});

	it("shows a homeless player the apartment the notary will sell once they own a home", async () => {
		const collector = cityHomePurchase();
		if (collector.data.type !== CITY_DATA_KINDS.CITY) {
			throw new Error("Expected a city collector fixture");
		}
		collector.data.data.snapshot = {
			...collector.data.data.snapshot,
			apartmentNotary: {
				ownedApartments: [], ownedCount: 0, accumulatedRent: 0, requiresHomePrice: 6_000
			}
		};
		await render(<CityMenu collector={collector} onChoose={jest.fn()} submitting={false} />);

		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		expect(screen.getByText("commands:report.city.homes.apartmentNotary.buyButtonLabel")).toBeTruthy();
		expect(screen.getByText("app:city.locks.apartmentRequiresHome")).toBeTruthy();
	});

	it("says on the row why an unaffordable home cannot be bought", async () => {
		const onChoose = jest.fn();
		const collector = cityHomePurchase(5_000, false);
		await render(<CityMenu collector={collector} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByText("app:city.actions.notary"));
		expect(screen.getByText("app:city.locks.missingMoney")).toBeTruthy();

		await fireEvent.press(screen.getByText(CITY_REACTION_KINDS.BUY_HOME));
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("presents a commerce with its purse and says what the purchase does before buying", async () => {
		const platform = jest.replaceProperty(Platform, "OS", "android");
		const onChoose = jest.fn();
		const collector = shopCollector("veterinarian", {
			availableCurrency: 51, shopId: "veterinarian"
		}, VETERINARIAN_TREATMENT);
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		expect(screen.getByText("commands:report.city.shops.veterinarian.label")).toBeTruthy();
		expect(screen.getByText("app:city.shop.balance.gem")).toBeTruthy();

		await fireEvent.press(screen.getByText("commands:shop.shopItems.lovePointsValue.name"));
		expect(onChoose).not.toHaveBeenCalled();
		expect(screen.getByText(/commands:shop\.shopItems\.lovePointsValue\.info/)).toBeTruthy();

		await fireEvent.press(screen.getByText("app:city.shop.buyFor"));
		expect(onChoose).toHaveBeenCalledWith(0);
		platform.restore();
	});

	it("leaves a commerce through the back chevron", async () => {
		const onChoose = jest.fn();
		const collector = shopCollector("leaving-shop", {
			availableCurrency: 51, shopId: "veterinarian"
		}, VETERINARIAN_TREATMENT);
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		await fireEvent.press(screen.getByLabelText("app:city.shop.close"));
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("says on the row why an article costs more than the available currency, and does not buy it", async () => {
		const onChoose = jest.fn();
		const collector = shopCollector("unaffordable-shop", { availableCurrency: 2 }, {
			shopItemId: 4, shopCategoryId: "slots"
		});
		await render(<AdventureCollector collector={collector} onChoose={onChoose} submitting={false} />);

		expect(screen.getByText("app:city.locks.missingMoney")).toBeTruthy();
		await fireEvent.press(screen.getByText("commands:shop.shopItems.slotExtension.name"));
		expect(screen.getByRole("button", {
			name: "app:city.shop.buyFor", disabled: true
		})).toBeTruthy();
		expect(onChoose).not.toHaveBeenCalled();
	});

	it.each(outcomeScenarios)("$name", async scenario => {
		await continueOutcome(scenario.renderOutcome, scenario.continueText, scenario.assertView);
	});

	it("promises expeditions only where the pet may leave", async () => {
		mockMapState.mockReturnValue({ status: "error" });
		const collector = destinationCollector();
		const { rerender } = await render(<AdventureCollector collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(screen.queryByText("app:collector.descriptions.destination")).toBeNull();
		await rerender(<AdventureCollector
			collector={{
				...collector,
				reactions: collector.reactions.map(reaction => reaction.type === REPORT_COLLECTOR_REACTION_KINDS.DESTINATION
					? {
						...reaction,
						data: {
							...reaction.data, allowsExpeditions: false
						}
					}
					: reaction)
			}}
			onChoose={jest.fn()}
			submitting={false}
		/>);
		expect(screen.getByText("app:collector.descriptions.destination")).toBeTruthy();
	});

	it("shows the map above the destination choices", async () => {
		mockMapState.mockReturnValue({
			status: "ready",
			data: {
				mapId: 1, mapType: "ci", hasArrived: true, imageUrl: MAP_IMAGE_URL
			}
		});
		jest.spyOn(Image, "getSize").mockImplementationOnce(() => Promise.resolve({
			width: 4096, height: 2744
		}));
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={destinationCollector()} onChoose={onChoose} submitting={false} />);

		expect(screen.getByLabelText("app:map.image").props.source).toEqual({ uri: MAP_IMAGE_URL });
		await fireEvent.press(screen.getAllByRole("button", { name: REPORT_COLLECTOR_REACTION_KINDS.DESTINATION })[1]);
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("keeps the destination choices answerable when the map cannot be loaded", async () => {
		mockMapState.mockReturnValue({ status: "error" });
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={destinationCollector()} onChoose={onChoose} submitting={false} />);

		expect(screen.queryByLabelText("app:map.image")).toBeNull();
		expect(screen.queryByText("app:common.error")).toBeNull();
		await fireEvent.press(screen.getAllByRole("button", { name: REPORT_COLLECTOR_REACTION_KINDS.DESTINATION })[0]);
		expect(onChoose).toHaveBeenCalledWith(0);
	});
});

describe("island boss encounter", () => {
	const monster = {
		id: "forestTroll", level: 42, energy: 1_500, attack: 310, defense: 180, speed: 90
	};

	it("introduces the boss with its statistics and answers at the original indexes", async () => {
		const onChoose = jest.fn();
		await render(<AdventureCollector collector={confirmationCollector("pve-fight", {
			type: REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT,
			data: {
				monster, mapId: 1001
			}
		})} onChoose={onChoose} submitting={false} />);

		expect(screen.getByText("small-event-description")).toBeTruthy();
		expect(screen.getByText("models:monsters.forestTroll.name")).toBeTruthy();
		expect(screen.getByText("models:monsters.forestTroll.description")).toBeTruthy();
		for (const value of [
			"310",
			"180",
			"90"
		]) { expect(screen.getByText(value)).toBeTruthy(); }

		await fireEvent.press(screen.getByText(GENERIC_REACTION_KINDS.REFUSE));
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("shows the boss before the story and keeps the choice in sight, unless it would hide half of the page", async () => {
		await render(<AdventureCollector collector={confirmationCollector("pve-fight", {
			type: REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT,
			data: {
				monster, mapId: 1001
			}
		})} onChoose={jest.fn()} submitting={false} />);
		const page = JSON.stringify(screen.toJSON());
		expect(page.indexOf("models:monsters.forestTroll.name")).toBeLessThan(page.indexOf("small-event-description"));

		const layout = (height: number): object => ({ nativeEvent: { layout: { height } } });
		await fireEvent(screen.getByTestId("boss-page"), "layout", layout(600));
		await fireEvent(screen.getByTestId("boss-choice"), "layout", layout(200));
		expect(screen.getByTestId("boss-choice-fixed")).toBeTruthy();
		await fireEvent(screen.getByTestId("boss-choice"), "layout", layout(320));
		expect(screen.queryByTestId("boss-choice-fixed")).toBeNull();
		await fireEvent(screen.getByTestId("boss-choice"), "layout", layout(200));
		expect(screen.getByTestId("boss-choice-fixed")).toBeTruthy();
	});

	it("tells the player they hid from the boss before going on", async () => {
		const onContinue = jest.fn();
		await render(<PveFightOutcomeScreen outcome={PVE_FIGHT_OUTCOMES.REFUSED} onContinue={onContinue} />);

		expect(screen.getByText("commands:report.pveFightRefusedStory")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.continueReport"));
		expect(onContinue).toHaveBeenCalledTimes(1);
	});
});
