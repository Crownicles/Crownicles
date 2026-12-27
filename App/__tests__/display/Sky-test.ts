import { changeLanguage } from "i18next";
import { makeFromServerPacket } from "ws-packets/src/MakePackets";
import { SkyObserveRes } from "ws-packets/src/fromServer/sky/SkyObserveRes";
import {
	SkyAsteroid, SkyEventDetails, SkyEventView, SkyObservation
} from "ws-packets/src/objects/Sky";
import { Scenery } from "ws-packets/src/objects/Scenery";
import {
	skyAgenda, skyRewardEffects, skyStory
} from "@/src/display/Sky";
import { smallEventStory } from "@/src/display/SmallEventStories";
import {
	anySmallEventText, promptText, withKarmaTrend
} from "@/src/display/SmallEventTexts";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import app from "../../../Lang/fr/app.json";
import commands from "../../../Lang/fr/commands.json";
import models from "../../../Lang/fr/models.json";
import smallEvents from "../../../Lang/fr/smallEvents.json";
import smallEventsSceneries from "../../../Lang/fr/smallEventsSceneries.json";

/** A Thursday evening. */
const MOMENT = new Date(2026, 11, 24, 21, 30).getTime();
const HOUR_MS = 3_600_000;
const ASTEROID: SkyAsteroid = {
	name: "Caillou", distanceLunar: 0.4, size: "house", hazardous: true, closeApproach: MOMENT + HOUR_MS
};
const RAW_KEY = /smallEvents|commands:|undefined|EMOTE NOT FOUND|\{\{/u;

function event(details: SkyEventDetails): SkyEventView {
	return {
		startDate: MOMENT, endDate: MOMENT + 2 * HOUR_MS, details
	};
}

function observing(details: SkyEventDetails, {
	isNight = true, auroraPet
}: {
	isNight?: boolean; auroraPet?: SkyObservation["auroraPet"];
} = {}): string {
	return skyStory(makeFromServerPacket(SkyObserveRes, {
		hasTelescope: true,
		moonPhase: "newMoon",
		isNight,
		observation: {
			event: event(details),
			reward: {
				money: 60, experience: 40
			},
			...auroraPet ? { auroraPet } : {}
		}
	}));
}

describe("the sky told in French", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
		const any = new Proxy({}, { get: (): string => "🔭" });
		applyServerBundle({
			language: "fr",
			namespaces: {
				app, commands, models, smallEvents, smallEventsSceneries
			},
			icons: {
				sky: {
					asteroid: "☄️", grazer: "💫", fireball: "💥", eclipse: "🌘", aurora: "🌌", fullMoon: "🌕", notebook: "📓", moonPhases: { newMoon: "🌑" }
				},
				other: {
					telescope: "🔭", iridescentPet: "🌈"
				},
				badges: { sky_observer: "🌠" },
				unitValues: {
					money: "💰", xp: "⭐", karma: "☯️"
				},
				materials: { 70: "🪨" },
				pets: { 1: {
					emoteMale: "🐶", emoteFemale: "🐕"
				} },
				commands: any
			},
			rules: fakeGameRules
		} as never);
	});

	it("announces each event of the next days with its day and hour", () => {
		const agenda = skyAgenda([
			event({
				type: "rendezvous", asteroid: ASTEROID
			}),
			event({
				type: "grazer", asteroid: ASTEROID
			}),
			event({ type: "fullMoon" }),
			event({
				type: "eclipse", body: "moon", kind: "penumbral", peak: MOMENT
			}),
			event({
				type: "eclipse", body: "sun", kind: "total", peak: MOMENT
			}),
			event({
				type: "aurora", band: "north"
			}),
			event({ type: "auroraForecast" })
		]);

		expect(agenda).not.toMatch(RAW_KEY);
		expect(agenda).toMatch(/jeudi.21:30 : \*\*Caillou\*\* passe, à observer à la lunette jusqu'à 23:30/u);
		expect(agenda).toMatch(/jeudi.22:30 : le petit astre/u);
		expect(agenda).toContain("la Lune se voilera légèrement");
		expect(agenda).toContain("la Lune cachera le Soleil");
		expect(agenda).toContain("au nord de la Contrée");
		expect(skyAgenda([])).toBe(smallEvents.space.agendaEmpty);
	});

	it("tells what the telescope shows", () => {
		expect(observing({
			type: "rendezvous", asteroid: ASTEROID
		})).toBe("Vous trouvez **Caillou** dans votre lunette, un astre grand comme une maison qui file à 0,4 fois la distance de la Lune. Les astronomes le tiennent pour dangereux et le suivent de près.");
		expect(observing({ type: "fullMoon" })).toBe(commands.sky.fullMoon);
	});

	it.each([
		[
			"moon",
			"total",
			true,
			"eclipse_moon"
		],
		[
			"moon",
			"penumbral",
			true,
			"eclipse_moon_penumbral"
		],
		[
			"moon",
			"penumbral",
			false,
			"eclipse_moon_day"
		],
		[
			"sun",
			"partial",
			false,
			"eclipse_sun"
		],
		[
			"sun",
			"partial",
			true,
			"eclipse_sun_night"
		]
	] as const)("tells an eclipse of the %s (%s, night: %s) as it is seen from there", (body, kind, isNight, key) => {
		expect(observing({
			type: "eclipse", body, kind, peak: MOMENT
		}, { isNight })).toBe(commands.sky[key]);
	});

	it.each([
		[
			{
				becameIridescent: true
			}, "la voilà irisée"
		],
		[
			{
				becameIridescent: false, iridescent: true
			}, "déjà aux couleurs d'une aurore"
		],
		[
			{
				becameIridescent: false
			}, "sans en garder les couleurs"
		],
		[
			{
				becameIridescent: false, away: true
			}, "explore au loin"
		]
	])("tells what the aurora did to the pet: %j", ({
		iridescent = false, ...result
	}: {
		becameIridescent: boolean; iridescent?: boolean; away?: boolean;
	}, words) => {
		const story = observing({
			type: "aurora", band: "north"
		}, { auroraPet: {
			...result,
			pet: {
				petTypeId: 1, petSex: "f", petNickname: "Moka", iridescent
			}
		} });
		expect(story).toContain("Moka");
		expect(story).toContain(words);
		expect(story).not.toMatch(RAW_KEY);
	});

	it("still says something true when nothing new is in the sky", () => {
		const quiet = skyStory(makeFromServerPacket(SkyObserveRes, {
			hasTelescope: true,
			moonPhase: "newMoon",
			isNight: false,
			nextRendezvous: event({
				type: "grazer", asteroid: ASTEROID
			})
		}));
		expect(quiet).toContain("La nouvelle lune reste invisible. Il fait jour.");
		expect(quiet).toMatch(/\*\*Caillou\*\*, jeudi.22:30, à observer jusqu'à 23:30/u);
		expect(skyStory(makeFromServerPacket(SkyObserveRes, {
			hasTelescope: false, moonPhase: "newMoon", isNight: false
		}))).toBe(commands.sky.noTelescope);
	});

	it("counts the observation and the notebook together", () => {
		const effects = skyRewardEffects({
			money: 60, experience: 40
		}, {
			money: 100, experience: 100, badge: "sky_observer"
		});
		expect(effects.map(effect => effect.value)).toEqual([
			"+160",
			"+140",
			app.common.yes
		]);
		expect(skyRewardEffects(undefined)).toEqual([]);
	});

	it("tells the meeting with the astronomer, the fallen fireball first", () => {
		const story = smallEventStory("space", {
			telescopeGiven: true,
			fireball: event({
				type: "fireball", startMapId: 1, endMapId: 2
			}) as never,
			dayObject: ASTEROID,
			agenda: [],
			questReward: {
				money: 50, experience: 50
			},
			sceneries: ["forest"]
		}) ?? "";
		expect(story).not.toMatch(RAW_KEY);
		expect(story.indexOf("boule de feu")).toBeLessThan(story.indexOf("Caillou"));
		expect(story).toContain("petite lunette de cuivre");
		expect(story).toContain("Carnet du ciel avance");
	});

	it("tells what the crater holds and what people say of the player", () => {
		const crater = smallEventStory("crater", {
			road: {
				startMapId: 1, endMapId: 2
			},
			loot: [
				{
					materialId: 70, quantity: 2
				}
			]
		});
		expect(crater).toContain(`${models.map_locations[1].name}`);
		expect(crater).toMatch(/🪨 \*\*.+\*\* x2/u);
		expect(smallEventStory("reputation", {
			tier: "wanted", sceneries: ["settlement"]
		})).not.toMatch(RAW_KEY);
	});
});

describe("texts written for what surrounds the player", () => {
	afterEach(() => jest.restoreAllMocks());

	it("completes the common texts with those of the scenery, whatever the variant", () => {
		jest.spyOn(Math, "random").mockReturnValue(0.999);
		expect(smallEventsSceneries.advanceTime.stories.desert.length).toBeGreaterThan(0);
		expect(anySmallEventText("pet.stories.loseTime", ["settlement"], {
			context: "m", pet: "Moka", amountDisplay: "10 min"
		})).toMatch(/village.*Moka/u);
		expect(anySmallEventText("findItem.stories", ["desert"])).toBe([smallEventsSceneries.findItem.stories.desert].flat().at(-1));
	});

	it("completes the variant of a counted text with the texts of the scenery", () => {
		jest.spyOn(Math, "random").mockReturnValue(0.999);
		const [scenery] = Object.keys(smallEventsSceneries.arenaVeteran.levelTooLow_one) as Scenery[];
		for (const count of [1, 3]) {
			const variant = count === 1 ? smallEventsSceneries.arenaVeteran.levelTooLow_one : smallEventsSceneries.arenaVeteran.levelTooLow_other;
			const written = [Reflect.get(variant, scenery) as string | string[]].flat().at(-1) ?? "";
			expect(anySmallEventText("arenaVeteran.levelTooLow", [scenery], { count }).slice(0, 12)).toBe(written.slice(0, 12));
		}
	});

	it("draws the weapon the player really holds", () => {
		const attack = (weapon?: string): string => smallEventStory("bigBad", {
			kind: "ALTERATION",
			receivedStory: "ambushedByGroup",
			effectId: "hurt",
			...weapon
				? { gear: {
					weapon, armor: "none"
				} }
				: {}
		}) ?? "";
		expect(attack("bareHands")).not.toMatch(/\$t\(|\{\{/);
		expect(attack()).not.toMatch(/\$t\(|\{\{/);
	});

	it("keeps to the common texts away from the continent or from any written scenery", () => {
		jest.spyOn(Math, "random").mockReturnValue(0.999);
		const last = smallEvents.findItem.stories.at(-1);
		expect(anySmallEventText("findItem.stories", undefined)).toBe(last);
		expect(anySmallEventText("space.intro", ["desert"])).toBe([smallEvents.space.intro].flat().at(-1));
	});

	it("tells a question with the same words however many times it is displayed", () => {
		const words = new Set([
			"a",
			"b",
			"c",
			"d",
			"e",
			"f"
		].map(id => promptText("witch.situation", {
			id, sceneries: ["swamp"]
		})));
		const once = promptText("witch.situation", {
			id: "a", sceneries: ["swamp"]
		});
		expect(promptText("witch.situation", {
			id: "a", sceneries: ["swamp"]
		})).toBe(once);
		expect(words.size).toBeGreaterThan(1);
	});

	it("only tells the trend of the karma", () => {
		expect(withKarmaTrend("Histoire.", { karma: 1 })).toContain("s'améliore");
		expect(withKarmaTrend("Histoire.", { karma: -1 })).toContain("se dégrade");
		expect(withKarmaTrend("Histoire.", {})).toBe("Histoire.");
		expect(withKarmaTrend("Histoire.", {
			karma: 1, karmaTier: "wellKnown"
		})).toContain("s'améliore, et votre réputation est bonne.");
		expect(withKarmaTrend("Histoire.", {
			karma: -1, karmaTier: "beloved"
		})).toContain("se dégrade, mais votre réputation reste excellente.");
	});
});
