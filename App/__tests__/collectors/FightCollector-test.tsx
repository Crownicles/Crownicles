import {
	act, fireEvent, render, screen, within
} from "@testing-library/react-native";
import {
	AccessibilityInfo, Animated, StyleSheet, TextStyle
} from "react-native";
import { FightActions } from "@/src/collectors/FightActionCollector";
import { FightConfirmCollector } from "@/src/collectors/FightConfirmCollector";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	FightLogRecord, fightStore, FightSnapshot
} from "@/src/store/FightStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { FightIntroductionRes } from "ws-packets/src/fromServer/fight/FightRes";
import { FightLiveView } from "@/src/components/FightBattle";
import { FightSession } from "@/src/collectors/FightCollector";
import { FightFighter } from "ws-packets/src/objects/Fight";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FightEffects } from "@/src/components/FightEffects";
import { fightCue } from "@/src/display/FightMotion";
import { FightStageLayout } from "@/src/display/FightStageLayout";

jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () => ({
	getItem: jest.fn().mockResolvedValue(null), setItem: jest.fn().mockResolvedValue(undefined)
}));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (path: string): string => path === "pets.1.emoteMale" ? "🐕" : "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	t: (key: string, options?: Record<string, unknown>): string => key === "commands:pet.shortPetField" ? `${String(options?.emote)} ${String(options?.name)}` : key,
	tArray: (key: string): string[] => [key]
} }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: (): {
	top: number; bottom: number; left: number; right: number;
} => ({
	top: 59, bottom: 34, left: 0, right: 0
}) }));
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: (): {
	open: never[]; react: jest.Mock; isAnswerPending: () => boolean;
} => ({
	open: [], react: jest.fn(), isAnswerPending: (): boolean => false
}) }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: (): { invalidateQueries: jest.Mock } => ({ invalidateQueries: jest.fn().mockResolvedValue(undefined) }) }));

/** A text drawn inside another one takes on its decoration, as React Native nests them. */
function textDecorationOf(text: string): TextStyle["textDecorationLine"] {
	let node: ReturnType<typeof screen.getByText> | null = screen.getByText(text);
	while (node) {
		const decoration = (StyleSheet.flatten(node.props.style) as TextStyle | undefined)?.textDecorationLine;
		if (decoration) {
			return decoration;
		}
		node = node.parent;
	}
	return undefined;
}

describe("fight collectors", () => {
	afterEach(() => fightStore.reset());
	it("keeps action positions stable and exposes details without submitting", async () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registry.dispatch(FightIntroductionRes.wireName, { introduction: {
			fightId: "duel",
			initiator: { isSelf: true },
			opponent: { isSelf: false },
			initiatorActions: [
				["heavyAttack", 7],
				["simpleAttack", 2],
				["resting", 0]
			],
			opponentActions: []
		} });
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "stable-turn",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightAction", data: { fightId: "duel" }
			},
			reactions: [
				{
					type: "fightAction", data: { id: "resting" }
				}, {
					type: "fightAction", data: { id: "simpleAttack" }
				}
			]
		});
		const choose = jest.fn();
		await render(<FightActions collector={collector} onChoose={choose} submitting={false} />);
		expect(screen.getByRole("button", { name: "models:fight_actions.heavyAttack.name" })).toBeDisabled();

		// An attack out of reach still tells what it does.
		await fireEvent(screen.getByRole("button", { name: "models:fight_actions.heavyAttack.name" }), "longPress");
		expect(screen.getByText("models:fight_actions.heavyAttack.description")).toBeTruthy();
		expect(choose).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByLabelText("app:common.back"));
		await fireEvent.press(screen.getByText("models:fight_actions.simpleAttack.name"));
		expect(choose).toHaveBeenCalledWith(1);
	});
	it("shows the current power of an action that wears down during the fight, and only on that action", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "worn-turn",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightAction", data: { fightId: "duel" }
			},
			reactions: [
				{
					type: "fightAction",
					data: {
						id: "darkAttack", powerMultiplier: 0.8
					}
				}, {
					type: "fightAction", data: { id: "simpleAttack" }
				}
			]
		});
		await render(<FightActions collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(screen.getAllByText("app:battle.powerMultiplier")).toHaveLength(1);
		expect(within(screen.getByRole("button", { name: "models:fight_actions.darkAttack.name" })).getByText("app:battle.powerMultiplier")).toBeTruthy();
	});
	it("lets the player cancel preparation at the original refusal index", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "confirm",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightConfirm",
				data: { playerStats: {
					classId: 1,
					fightRanking: { glory: 500 },
					energy: {
						value: 90, max: 100
					},
					attack: 10,
					defense: 5,
					speed: 8,
					breath: {
						base: 3, max: 10, regen: 2
					}
				} }
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "accept", data: {}
				},
				{
					type: "refuse", data: {}
				}
			]
		});
		const choose = jest.fn();
		await render(<FightConfirmCollector collector={collector} onChoose={choose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:collector.refuse"));
		expect(choose).toHaveBeenCalledWith(2);
	});
	it.each([
		{
			isOnExpedition: true, struck: true
		}, {
			isOnExpedition: false, struck: false
		}
	])("strikes out the pet only when it is away on an expedition (expedition: $isOnExpedition)", async ({
		isOnExpedition, struck
	}) => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "confirm-pet",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightConfirm",
				data: { playerStats: {
					classId: 1,
					fightRanking: { glory: 500 },
					energy: {
						value: 90, max: 100
					},
					attack: 10,
					defense: 5,
					speed: 8,
					breath: {
						base: 3, max: 10, regen: 2
					},
					pet: {
						petTypeId: 1, petSex: "m", petNickname: "Rex", isOnExpedition
					}
				} }
			},
			reactions: [
				{
					type: "accept", data: {}
				},
				{
					type: "refuse", data: {}
				}
			]
		});
		await render(<FightConfirmCollector collector={collector} onChoose={jest.fn()} submitting={false} />);
		expect(textDecorationOf("app:pet.name")).toBe(struck ? "line-through" : undefined);
		expect(screen.queryByText("app:pet.powers.expedition") !== null).toBe(isOnExpedition);
	});
	it("sends the original action index once even if the player taps twice", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "turn",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightAction", data: { fightId: "duel" }
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "fightAction", data: { id: "rest" }
				},
				{
					type: "fightAction", data: { id: "simpleAttack" }
				}
			]
		});
		const choose = jest.fn();
		await render(<FightActions collector={collector} onChoose={choose} submitting={false} />);
		await fireEvent.press(screen.getByText("models:fight_actions.rest.name"));
		await fireEvent.press(screen.getByText("models:fight_actions.rest.name"));
		expect(choose).toHaveBeenCalledTimes(1);
		expect(choose).toHaveBeenCalledWith(1);
	});
});

function battle(): FightSnapshot {
	const fighter: FightFighter = {
		isSelf: true,
		name: "Aster",
		classId: 1,
		level: 10,
		stats: {
			power: 80, maxEnergy: 100, attack: 15, defense: 12, speed: 20, breath: 6, maxBreath: 10, breathRegen: 2
		}
	};
	return {
		introduction: {
			fightId: "screen",
			initiator: fighter,
			opponent: {
				...fighter, name: "Arsene", isSelf: false
			},
			initiatorActions: [["simpleAttack", 2]],
			opponentActions: []
		},
		status: {
			fightId: "screen",
			numberOfTurn: 3,
			maxNumberOfTurn: 26,
			activeFighter: {
				...fighter, name: "Arsene", isSelf: false
			},
			defendingFighter: fighter
		},
		logs: [],
		result: null,
		reward: null,
		monsterReward: null,
		error: null,
		visible: true,
		waiting: true,
		playedSequence: 0
	};
}

describe("live battle presentation", () => {
	beforeEach(() => jest.mocked(AsyncStorage.getItem).mockResolvedValue(null));
	afterEach(() => {
		jest.restoreAllMocks();
		jest.useRealTimers();
	});
	it("leaves animation speed in the app settings", async () => {
		await render(<FightLiveView fight={battle()} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.queryByRole("switch", { name: "app:battle.speed.fast" })).toBeNull();
	});
	it("shows a recoverable refusal without a fake waiting battle", async () => {
		const close = jest.fn();
		await render(<FightLiveView fight={{
			...battle(), introduction: null, status: null, error: "energy"
		}} onChoose={jest.fn()} submitting={false} onClose={close} />);
		expect(screen.getByText("app:arena.errors.energy")).toBeTruthy();
		expect(screen.queryByText("app:battle.preparing")).toBeNull();
		await fireEvent.press(screen.getByText("app:battle.returnToArena"));
		expect(close).toHaveBeenCalledTimes(1);
	});
	it("names an arena duel, and a friendly fight with the level its fighters are brought down to", async () => {
		const view = await render(<FightLiveView fight={battle()} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByText(/app:battle\.duel/)).toBeTruthy();
		const friendly = battle();
		await view.rerender(<FightLiveView fight={{
			...friendly,
			introduction: {
				...friendly.introduction!, friendly: true, levelCap: 100
			}
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByText(/app:battle\.friendlyLevelCap/)).toBeTruthy();
		expect(screen.queryByText(/app:battle\.duel/)).toBeNull();
	});
	it("offers the journal once there is something to read in it", async () => {
		await render(<FightLiveView fight={battle()} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.queryByRole("button", { name: "app:arena.log" })).toBeNull();
		expect(screen.getByLabelText("app:arena.waiting")).toBeTruthy();
	});
	describe("the exchange told between the fighters", () => {
		const pet = {
			typeId: 1, nickname: "Milo", rarity: 1, sex: "m" as const, loveLevel: 5, force: 10, feedDelay: 0, iridescent: false
		};
		const event = (sequence: number, isSelf: boolean, fightActionId: string, more: object = {}): FightLogRecord => ({
			sequence,
			before: battle().status!,
			entry: {
				fightId: "screen", fighter: { isSelf }, fightActionId, status: "normal", ...more
			}
		});
		const logs = [
			event(1, true, "simpleAttack"),
			event(2, true, "fireAttack", { fightActionEffectDealt: { damages: 40 } }),
			event(3, true, "bite", {
				pet, fightActionEffectDealt: { damages: 8 }
			}),
			event(4, false, "heavyAttack", {
				status: "critical", fightActionEffectDealt: { damages: 60 }, fightActionEffectReceived: { damages: 5 }
			}),
			event(5, true, "poisoned", {
				status: "active", fightActionEffectDealt: { damages: 17 }
			})
		];
		const turn = Object.assign(new ReactionCollectorCreation(), {
			id: "own-turn",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightAction", data: { fightId: "screen" }
			},
			reactions: [
				{
					type: "fightAction", data: { id: "simpleAttack" }
				}
			]
		});
		beforeEach(() => jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true));

		/** Every motion ends as soon as it starts: only the reading time is left to wait for. */
		const skipMotion = (): void => {
			jest.useFakeTimers();
			jest.spyOn(Animated, "timing").mockReturnValue({
				start: callback => callback?.({ finished: true }), stop: jest.fn(), reset: jest.fn()
			});
		};

		it("adds a bubble per event on the side of whoever caused it, from the player's last move on", async () => {
			await render(<FightLiveView fight={{
				...battle(), logs, playedSequence: 4
			}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);

			// The poison bites the player: it is the opponent's doing.
			const [
				attack,
				bite,
				...othersMine
			] = screen.getAllByTestId("fight-bubble-self");
			const [
				critical,
				poison,
				...othersTheirs
			] = screen.getAllByTestId("fight-bubble-opponent");
			expect([...othersMine, ...othersTheirs]).toHaveLength(0);
			expect(within(poison).getByText("Models:fight_actions.poisoned.name")).toBeTruthy();
			expect(within(attack).getByText("40")).toBeTruthy();
			expect(within(bite).getByText("Milo")).toBeTruthy();
			expect(within(critical).getByText("60")).toBeTruthy();
			expect(within(critical).getByText("app:battle.criticalHit")).toBeTruthy();
			expect(within(critical).getByText("app:battle.opponentRecoil")).toBeTruthy();
			expect(screen.queryByText("Models:fight_actions.simpleAttack.name")).toBeNull();
			expect(screen.getByText("app:battle.acting.opponentAttacks")).toBeTruthy();
		});
		it("sums the exchange up before the player may act, then leaves them the choice", async () => {
			skipMotion();
			const initial = battle();
			const choose = jest.fn();
			const view = await render(<FightLiveView fight={initial} onChoose={choose} submitting={false} onClose={jest.fn()} />);
			await view.rerender(<FightLiveView fight={{
				...initial, logs
			}} collector={turn} onChoose={choose} submitting={false} onClose={jest.fn()} />);
			for (let played = 0; played < logs.length; played++) {
				expect(screen.queryByTestId("fight-tally")).toBeNull();
				await act(() => jest.advanceTimersByTime(6500));
			}
			await act(() => jest.advanceTimersByTime(600));

			// The last event is over, and the recap has had its time by now or is having it.
			expect(screen.getByLabelText("app:battle.losses.opponent 53")).toBeTruthy();
			expect(screen.getByLabelText("app:battle.losses.self 77")).toBeTruthy();
			await act(() => jest.advanceTimersByTime(2000));
			expect(screen.getByText("app:battle.yourTurn")).toBeTruthy();

			// What happened comes back, to be read while choosing.
			expect(screen.queryByTestId("fight-tally")).toBeNull();
			expect(screen.getAllByTestId(/^fight-bubble-(self|opponent)$/)).toHaveLength(4);
			await fireEvent.press(screen.getByRole("button", { name: "models:fight_actions.simpleAttack.name" }));
			expect(choose).toHaveBeenCalledWith(0);
		});
		it("holds the attacks while the recap is read", async () => {
			skipMotion();
			const initial = battle();
			const choose = jest.fn();
			const played = {
				...initial, logs, playedSequence: 5
			};
			const view = await render(<FightLiveView fight={{
				...played, logs: logs.slice(0, 4), playedSequence: 4
			}} onChoose={choose} submitting={false} onClose={jest.fn()} />);
			await view.rerender(<FightLiveView fight={{
				...played, playedSequence: 4
			}} collector={turn} onChoose={choose} submitting={false} onClose={jest.fn()} />);
			await act(() => jest.advanceTimersByTime(1400));
			expect(screen.getByText("app:battle.recap")).toBeTruthy();
			await fireEvent.press(screen.getByRole("button", { name: "models:fight_actions.simpleAttack.name" }));
			expect(choose).not.toHaveBeenCalled();
			await act(() => jest.advanceTimersByTime(2000));
			await fireEvent.press(screen.getByRole("button", { name: "models:fight_actions.simpleAttack.name" }));
			expect(choose).toHaveBeenCalledWith(0);
		});
		it("does not sum up again a turn already read, and keeps the whole fight in the journal", async () => {
			await render(<FightLiveView fight={{
				...battle(), logs, playedSequence: 5
			}} collector={turn} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
			expect(screen.getByText("app:battle.yourTurn")).toBeTruthy();
			expect(screen.queryByTestId("fight-tally")).toBeNull();
			await fireEvent.press(screen.getByRole("button", { name: "app:arena.log" }));
			expect(within(screen.getByTestId("fight-journal-scroll")).getByText("Models:fight_actions.simpleAttack.name")).toBeTruthy();
		});
		it("leaves the bubbles in place of a recap that would count nothing", async () => {
			await render(<FightLiveView fight={{
				...battle(), logs: [event(1, true, "fireAttack", { status: "missed" })], playedSequence: 1
			}} collector={turn} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
			expect(screen.queryByTestId("fight-tally")).toBeNull();
			expect(screen.getByText("app:battle.missed")).toBeTruthy();
			expect(screen.getByText("app:battle.yourTurn")).toBeTruthy();
		});
		it("plays the events of a turn one at a time", async () => {
			await render(<FightLiveView fight={{
				...battle(), logs
			}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
			expect(screen.getByText("Models:fight_actions.simpleAttack.name")).toBeTruthy();
			expect(screen.queryByText("Models:fight_actions.fireAttack.name")).toBeNull();
		});
	});
	it("holds the number of a blow back until it lands", async () => {
		jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
		jest.spyOn(Animated, "timing").mockReturnValue({
			start: jest.fn(), stop: jest.fn(), reset: jest.fn()
		});
		const initial = battle();
		const fight = {
			...initial,
			logs: [
				{
					sequence: 1,
					before: initial.status!,
					entry: {
						fightId: "screen", fighter: { isSelf: false }, fightActionId: "heavyAttack", status: "normal", fightActionEffectDealt: { damages: 40 }
					}
				}
			]
		};
		const view = await render(<FightLiveView fight={fight} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByTestId("fight-bubble-opponent")).toBeTruthy();
		expect(screen.queryByTestId("fight-bubble-number")).toBeNull();
		await view.unmount();
		await render(<FightLiveView fight={{
			...fight, playedSequence: 1
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByText("40")).toBeTruthy();
	});
	it("warns of an attack played short of breath, which can still be chosen", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "breathless-turn",
			endTime: Date.now() + 60_000,
			data: {
				type: "fightAction", data: { fightId: "duel" }
			},
			reactions: [
				{
					type: "fightAction", data: { id: "heavyAttack" }
				}, {
					type: "fightAction", data: { id: "simpleAttack" }
				}
			]
		});
		Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(FightIntroductionRes.wireName, { introduction: {
			fightId: "duel",
			initiator: { isSelf: true },
			opponent: { isSelf: false },
			initiatorActions: [["heavyAttack", 7], ["simpleAttack", 2]],
			opponentActions: []
		} });
		const choose = jest.fn();
		await render(<FightActions collector={collector} breath={6} onChoose={choose} submitting={false} />);
		const heavy = screen.getByRole("button", { name: "models:fight_actions.heavyAttack.name" });
		expect(screen.getAllByText("app:battle.failureRisk")).toHaveLength(1);
		expect(within(heavy).getByText("app:battle.failureRisk")).toBeTruthy();
		expect(within(heavy).getByText("app:profile.formats.progress")).toBeTruthy();
		await fireEvent.press(heavy);
		expect(choose).toHaveBeenCalledWith(0);
	});
	it("keeps each fighter in their place during an opponent turn and exposes their details", async () => {
		await render(<FightLiveView fight={battle()} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(within(screen.getByTestId("fight-fighter-self")).getByText("Aster")).toBeTruthy();
		expect(within(screen.getByTestId("fight-fighter-opponent")).getByText("Arsene")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "app:arena.details : Aster" }));
		expect(screen.getAllByText("app:arena.stats.attack").length).toBeGreaterThan(0);
		expect(screen.getAllByText("15").length).toBeGreaterThan(0);
	});
	it("lists every attack of the opponent with its breath cost in their details", async () => {
		const initial = battle();
		await render(<FightLiveView fight={{
			...initial,
			introduction: {
				...initial.introduction!,
				opponentActions: [
					["heavyAttack", 7],
					["ultimateAttack", 9]
				]
			}
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		await fireEvent.press(screen.getByRole("button", { name: "app:arena.details : Arsene" }));
		expect(screen.getByText("app:arena.attacks")).toBeTruthy();
		expect(screen.getByText("models:fight_actions.heavyAttack.name")).toBeTruthy();
		expect(screen.getByText("models:fight_actions.ultimateAttack.name")).toBeTruthy();
		expect(screen.getByText("9")).toBeTruthy();

		// The player's own attacks stay in the action grid: only one of them is on screen.
		expect(screen.getAllByText("models:fight_actions.simpleAttack.name")).toHaveLength(1);
	});
	it("names the opponent's pet in their details with its emoji, the way game texts quote a pet", async () => {
		const initial = battle();
		await render(<FightLiveView fight={{
			...initial,
			introduction: {
				...initial.introduction!,
				opponentPet: {
					typeId: 1, nickname: "Milo", rarity: 1, sex: "m", loveLevel: 5, force: 10, feedDelay: 0, iridescent: false
				}
			}
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		await fireEvent.press(screen.getByRole("button", { name: "app:arena.details : Arsene" }));

		// The portrait already wears the pet's emoji: look for it on the row naming the pet only.
		let petRow: ReturnType<typeof screen.getByText> | null = screen.getByText("app:arena.pet");
		while (petRow && within(petRow).queryByText("Milo") === null) {
			petRow = petRow.parent;
		}
		expect(petRow).not.toBeNull();
		expect(within(petRow!).getByLabelText("🐕")).toBeTruthy();
	});
	it("shows both fighters' current statistics without opening their details", async () => {
		const initial = battle();
		const view = await render(<FightLiveView fight={initial} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(within(screen.getByTestId("fight-stat-attack-self")).getByText("15")).toBeTruthy();
		expect(within(screen.getByTestId("fight-stat-defense-opponent")).getByText("12")).toBeTruthy();
		expect(within(screen.getByTestId("fight-stat-speed-opponent")).getByText("20")).toBeTruthy();
		const status = initial.status!;
		await view.rerender(<FightLiveView fight={{
			...initial,
			status: {
				...status,
				defendingFighter: {
					...status.defendingFighter,
					stats: {
						...status.defendingFighter.stats, attack: 31, defense: 25
					}
				}
			}
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(within(screen.getByTestId("fight-stat-attack-self")).getByText("31")).toBeTruthy();
		expect(within(screen.getByTestId("fight-stat-defense-self")).getByText("25")).toBeTruthy();
	});
	it("waits for the final animation before revealing victory and retains the full journal", async () => {
		jest.useFakeTimers();
		let finish: ((result: { finished: boolean }) => void) | undefined;
		jest.spyOn(Animated, "timing").mockImplementation((_value, config) => ({
			start: callback => {
				// The gauges and the feed slide on the native driver too, but nothing waits for them.
				if (config.useNativeDriver && callback) {
					finish = callback;
				}
			},
			stop: jest.fn(),
			reset: jest.fn()
		}));
		const initial = battle();
		const view = await render(<FightLiveView fight={initial} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		const final = {
			...initial,
			logs: [
				{
					sequence: 1,
					before: initial.status!,
					entry: {
						fightId: "screen", fighter: { isSelf: true }, fightActionId: "heavyAttack", status: "critical", fightActionEffectDealt: { damages: 80 }
					}
				}
			],
			result: {
				winner: {
					isSelf: true, name: "Aster", finalEnergy: 80, maxEnergy: 100
				},
				loser: {
					isSelf: false, name: "Arsene", finalEnergy: 0, maxEnergy: 100
				},
				draw: false,
				turns: 3
			}
		};
		await view.rerender(<FightLiveView fight={final} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.queryByText("app:arena.victory")).toBeNull();
		expect(screen.getByTestId("fight-effect-heavy", { includeHiddenElements: true })).toBeTruthy();
		await act(() => finish?.({ finished: true }));
		expect(screen.queryByText("app:arena.victory")).toBeNull();
		await act(() => jest.advanceTimersByTime(6500));
		expect(screen.getByText("app:arena.victory")).toBeTruthy();
		await fireEvent.press(screen.getAllByRole("button", { name: "app:arena.log" })[0]);
		expect(screen.getByText("Models:fight_actions.heavyAttack.name")).toBeTruthy();
	});
	it("ends an island boss fight on its loot and leads back to the adventure", async () => {
		const initial = battle();
		const close = jest.fn();
		const bossFight: FightSnapshot = {
			...initial,
			introduction: {
				...initial.introduction!,
				opponent: {
					isSelf: false, monsterId: "forestTroll"
				}
			},
			result: {
				winner: {
					isSelf: true, name: "Aster", finalEnergy: 40, maxEnergy: 100
				},
				loser: {
					isSelf: false, monsterId: "forestTroll", finalEnergy: 0, maxEnergy: 900
				},
				draw: false,
				turns: 12
			},
			monsterReward: {
				money: 120,
				experience: 340,
				guildXp: 0,
				guildPoints: 15,
				materialLoot: [
					{
						materialId: 54, quantity: 3
					}
				]
			}
		};
		await render(<FightLiveView fight={bossFight} onChoose={jest.fn()} submitting={false} onClose={close} />);
		expect(screen.getByText("app:arena.victory")).toBeTruthy();

		// Long loot scrolls on its own: the way back to the adventure stays outside it, always in reach.
		const results = screen.getByTestId("fight-result-scroll");
		expect(within(results).getByText("+120")).toBeTruthy();
		expect(within(results).queryByText("app:adventure.continueReport")).toBeNull();
		expect(screen.getByText("+120")).toBeTruthy();
		expect(screen.getByText("+340")).toBeTruthy();
		expect(screen.getByText("+15")).toBeTruthy();
		expect(screen.getByText("+3")).toBeTruthy();
		expect(screen.queryByText("app:battle.monsterReward.guildXp")).toBeNull();
		expect(screen.queryByText("app:battle.returnToArena")).toBeNull();
		await fireEvent.press(screen.getByText("app:adventure.continueReport"));
		expect(close).toHaveBeenCalledTimes(1);
	});
	it("ends a fight against a king guard on its rewards, with no glory at stake", async () => {
		const initial = battle();
		const guardFight: FightSnapshot = {
			...initial,
			introduction: {
				...initial.introduction!,
				opponent: {
					isSelf: false, isKingGuard: true
				}
			},
			result: {
				winner: {
					isSelf: true, name: "Aster", finalEnergy: 40, maxEnergy: 100
				},
				loser: {
					isSelf: false, isKingGuard: true, finalEnergy: 0, maxEnergy: 300
				},
				draw: false,
				turns: 9
			},
			reward: {
				points: 35, money: 42, draw: false, won: true
			}
		};
		await render(<FightLiveView fight={guardFight} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByText("app:arena.victory")).toBeTruthy();
		expect(screen.getByText("app:arena.kingGuardNoGlory")).toBeTruthy();
		expect(screen.getAllByText("app:arena.kingGuards.unnamed").length).toBeGreaterThan(0);
		expect(screen.getByText("42")).toBeTruthy();
		expect(screen.queryByText("app:arena.league")).toBeNull();
		expect(screen.getByText("app:battle.returnToArena")).toBeTruthy();
	});
	it("omits moving visual effects when reduced motion is enabled", async () => {
		jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
		const initial = battle();
		const view = await render(<FightLiveView fight={initial} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		await act(async () => undefined);
		await view.rerender(<FightLiveView fight={{
			...initial,
			logs: [
				{
					sequence: 1,
					before: initial.status!,
					entry: {
						fightId: "screen", fighter: { isSelf: true }, fightActionId: "fireAttack", status: "normal"
					}
				}
			]
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.queryByTestId("fight-effect-flame", { includeHiddenElements: true })).toBeNull();
	});
	it("shows the assisting pet for an action that arrived before the battle view mounted", async () => {
		jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
		jest.spyOn(Animated, "timing").mockReturnValue({
			start: jest.fn(), stop: jest.fn(), reset: jest.fn()
		});
		const initial = battle();
		const pet = {
			typeId: 1, nickname: "Milo", rarity: 1, sex: "m" as const, loveLevel: 5, force: 10, feedDelay: 0, iridescent: false
		};
		await render(<FightLiveView fight={{
			...initial,
			logs: [
				{
					sequence: 1,
					before: initial.status!,
					entry: {
						fightId: "screen",
						fighter: {
							isSelf: true, name: "Aster"
						},
						fightActionId: "stealWeapon",
						status: "success",
						pet
					}
				}
			]
		}} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		expect(screen.getByTestId("fight-active-pet").props.accessibilityLabel).toBe("Milo");
		expect(screen.getByTestId("fight-particle-stolen-weapon", { includeHiddenElements: true })).toBeTruthy();
	});
});

describe("battle screen layout", () => {
	afterEach(() => fightStore.reset());
	it("switches to the dense layout when the measured room is too small", async () => {
		await render(<FightLiveView fight={battle()} onChoose={jest.fn()} submitting={false} onClose={jest.fn()} />);
		const cardGap = (): number => StyleSheet.flatten(screen.getByRole("button", { name: "app:arena.details : Aster" }).props.style).gap;
		const roomy = cardGap();
		await fireEvent(screen.getByTestId("fight-frame"), "layout", { nativeEvent: { layout: {
			height: 600, width: 390
		} } });
		expect(cardGap()).toBeLessThan(roomy);
	});
	it("keeps the battle clear of the status bar now that it no longer scrolls", async () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registry.dispatch(FightIntroductionRes.wireName, { introduction: {
			fightId: "safe-area", initiator: { isSelf: true }, opponent: { isSelf: false }, initiatorActions: [["simpleAttack", 2]], opponentActions: []
		} });
		const view = await render(<FightSession />);
		const rendered = JSON.stringify(view.toJSON());
		expect(rendered).toContain("\"paddingTop\":59");
		expect(rendered).toContain("\"paddingBottom\":34");
	});
});

/** The opponent at the top right, the player at the bottom left. */
const LAYOUT: FightStageLayout = {
	points: {
		self: {
			x: 38, y: 400
		},
		opponent: {
			x: 362, y: 38
		}
	},
	cards: {
		self: {
			top: 362, height: 120
		},
		opponent: {
			top: 0, height: 120
		}
	}
};

describe("rendered attack trajectories", () => {
	it.each([
		"normal",
		"critical",
		"missed",
		"maxUses"
	])("gives cannon outcome %s its own visible behavior", async status => {
		const damages = status === "normal" || status === "critical" ? 27 : 0;
		const cue = fightCue({
			fightId: "outcome", fighter: { isSelf: true }, fightActionId: "canonAttack", status, fightActionEffectDealt: { damages }
		});
		await render(<FightEffects cue={cue} progress={new Animated.Value(0.44)} layout={LAYOUT} width={400} />);
		const find = (id: string): ReturnType<typeof screen.queryByTestId> => screen.queryByTestId(`fight-particle-${id}`, { includeHiddenElements: true });
		expect(Boolean(find("cannon-shell"))).toBe(status !== "maxUses");
		expect(Boolean(find("cannon-impact-ring"))).toBe(damages > 0);
		expect(Boolean(find("cannon-critical-pressure"))).toBe(status === "critical");
		expect(Boolean(find("failed-preparation"))).toBe(status === "maxUses");
	});
	it("winds up a heavy weapon at its owner before striking with a short impact", async () => {
		const progress = new Animated.Value(0.2);
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf: true }, fightActionId: "heavyAttack", status: "normal"
		});
		await render(<FightEffects cue={cue} progress={progress} layout={LAYOUT} width={400} />);
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-raised-weapon", { includeHiddenElements: true }).props.style).transform).toEqual(expect.arrayContaining([{ translateX: 38 }, { translateY: 368 }]));
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-downward-impact", { includeHiddenElements: true }).props.style).opacity).toBe(0);
		await act(() => progress.setValue(0.4));
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-raised-weapon", { includeHiddenElements: true }).props.style).transform).toEqual(expect.arrayContaining([{ translateX: 362 }, { translateY: 38 }]));
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-impact-core", { includeHiddenElements: true }).props.style).opacity).toBe(1);
		await act(() => progress.setValue(0.56));
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-impact-core", { includeHiddenElements: true }).props.style).opacity).toBe(0);
	});
	it.each([true, false])("lands a fireball on the defender at the impact frame (self: %s)", async isSelf => {
		const progress = new Animated.Value(0);
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf }, fightActionId: "fireAttack", status: "normal"
		});
		await render(<FightEffects cue={cue} progress={progress} layout={LAYOUT} width={400} />);
		await act(() => progress.setValue(0.4));
		const style = StyleSheet.flatten(screen.getByTestId("fight-particle-fireball", { includeHiddenElements: true }).props.style);
		expect(style.transform).toEqual(expect.arrayContaining(isSelf ? [{ translateX: 362 }, { translateY: 38 }] : [{ translateX: 38 }, { translateY: 400 }]));
		expect(style.opacity).toBe(1);
	});
	it("brings the boomerang back to its sender before disappearing", async () => {
		const progress = new Animated.Value(0);
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf: true }, fightActionId: "boomerangAttack", status: "normal"
		});
		await render(<FightEffects cue={cue} progress={progress} layout={LAYOUT} width={400} />);
		await act(() => progress.setValue(0.4));
		expect(StyleSheet.flatten(screen.getByTestId("fight-particle-boomerang", { includeHiddenElements: true }).props.style).transform).toEqual(expect.arrayContaining([{ translateX: 362 }]));
		await act(() => progress.setValue(1));
		const style = StyleSheet.flatten(screen.getByTestId("fight-particle-boomerang", { includeHiddenElements: true }).props.style);
		expect(style.transform).toEqual(expect.arrayContaining([{ translateX: 38 }]));
		expect(style.opacity).toBe(0);
	});
	it("retains the swing but omits contact effects when a heavy attack misses", async () => {
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf: true }, fightActionId: "heavyAttack", status: "missed"
		});
		await render(<FightEffects cue={cue} progress={new Animated.Value(0.4)} layout={LAYOUT} width={400} />);
		expect(screen.getByTestId("fight-particle-raised-weapon", { includeHiddenElements: true })).toBeTruthy();
		expect(screen.queryByTestId("fight-particle-shockwave", { includeHiddenElements: true })).toBeNull();
		expect(screen.queryByTestId("fight-particle-impact-core", { includeHiddenElements: true })).toBeNull();
		expect(screen.getByText("app:battle.missed", { includeHiddenElements: true })).toBeTruthy();
	});
	it("sends a missed projectile past the target without a heat impact", async () => {
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf: true }, fightActionId: "fireAttack", status: "missed"
		});
		await render(<FightEffects cue={cue} progress={new Animated.Value(0.4)} layout={LAYOUT} width={400} />);
		const style = StyleSheet.flatten(screen.getByTestId("fight-particle-fireball", { includeHiddenElements: true }).props.style);
		expect(style.transform).toEqual(expect.arrayContaining([{ translateX: 390 }]));
		expect(screen.queryByTestId("fight-particle-heat-ripple", { includeHiddenElements: true })).toBeNull();
	});
	it("shows poison damage on the affected fighter without launching another projectile", async () => {
		const cue = fightCue({
			fightId: "trajectory", fighter: { isSelf: true }, fightActionId: "poisoned", status: "active", fightActionEffectDealt: { damages: 17 }
		});
		await render(<FightEffects cue={cue} progress={new Animated.Value(0.6)} layout={LAYOUT} width={400} />);
		const style = StyleSheet.flatten(screen.getByTestId("fight-particle-venom-pool", { includeHiddenElements: true }).props.style);
		expect(style.transform).toEqual(expect.arrayContaining([{ translateX: 38 }]));
		expect(style.opacity).toBeGreaterThan(0);
		expect(screen.queryByTestId("fight-particle-venom-drop", { includeHiddenElements: true })).toBeNull();
	});
});
