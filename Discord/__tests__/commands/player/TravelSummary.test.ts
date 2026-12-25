import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/CrowniclesShard", () => ({
	keycloakConfig: {},
	shardId: 0
}));
vi.mock("../../../src/bot/DiscordCache");
vi.mock("../../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));
vi.mock("../../../src/utils/DisplayUtils", () => ({
	DisplayUtils: { getEscapedUsername: vi.fn().mockResolvedValue("Tester") }
}));
vi.mock("../../../../Lib/src/logs/CrowniclesLogger", () => ({
	CrowniclesLogger: { warn: vi.fn() }
}));

import {
	DiscordAPIError, ReactionCollector, RESTJSONErrorCodes
} from "discord.js";
import { DiscordCache } from "../../../src/bot/DiscordCache";
import { PacketUtils } from "../../../src/utils/PacketUtils";
import { reportTravelSummary } from "../../../src/commands/player/report/travel/TravelSummary";
import {
	CommandReportReinforceSailPacketReq, CommandReportSetOffPacketReq, CommandReportTravelSummaryRes, CommandReportUseTokensPacketReq, CommandReportWakeUpPacketReq
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { AffectionSheet } from "../../../../Lib/src/types/AffectionSheet";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS, ALTERATION_REMEDIES
} from "../../../../Lib/src/constants/AlterationConstants";
import { REMEDY_SOURCES } from "../../../../Lib/src/constants/AffectionSheetConstants";
import {
	fakeCollectorMessage, wait
} from "../../bot/fakeCollectorMessage";

const USER_ID = "user";

const user = {
	id: USER_ID,
	displayName: "Tester",
	displayAvatarURL: (): string => "https://example.com/avatar.png"
};

const context = {
	discord: {
		interaction: "report-interaction",
		language: "fr",
		user: USER_ID
	},
	keycloakId: "keycloak"
} as PacketContext;

function travelSummaryWithTokens(): CommandReportTravelSummaryRes {
	const now = Date.now();
	return {
		startMap: {
			id: 1, type: "ci"
		},
		endMap: {
			id: 2, type: "ci"
		},
		startTime: now - 60_000,
		arriveTime: now + 60_000,
		nextStopTime: now + 30_000,
		isOnBoat: false,
		points: {
			show: false, cumulated: 0
		},
		energy: {
			show: false, current: 0, max: 0
		},
		tokens: {
			cost: 1, canAfford: true
		},
		isInCity: false
	} as CommandReportTravelSummaryRes;
}

function unknownInteractionError(): DiscordAPIError {
	return new DiscordAPIError(
		{
			message: "Unknown interaction",
			code: RESTJSONErrorCodes.UnknownInteraction
		},
		RESTJSONErrorCodes.UnknownInteraction,
		404,
		"POST",
		"https://discord.com/api/v10/interactions/id/token/callback",
		{}
	);
}

describe("reportTravelSummary", () => {
	beforeEach(() => {
		vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
	});

	it("still asks Core to use the tokens when the click expired before being acknowledged (#5059)", async () => {
		const collectors: ReactionCollector[] = [];
		vi.mocked(DiscordCache.getInteraction).mockReturnValue({
			userLanguage: "fr",
			user,
			editReply: (): Promise<unknown> => Promise.resolve(fakeCollectorMessage(collectors))
		} as never);
		await reportTravelSummary(travelSummaryWithTokens(), context);
		expect(collectors).toHaveLength(1);

		const expiredClick = {
			user,
			customId: "useTokens",
			createdTimestamp: Date.now() - 4000,
			update: (): Promise<void> => Promise.reject(unknownInteractionError()),
			followUp: (): Promise<void> => Promise.reject(new Error("The reply to this interaction has not been sent or deferred.")),
			message: { edit: vi.fn().mockResolvedValue(undefined) }
		};
		collectors[0].emit("collect", expiredClick, user);
		await wait(0);

		expect(expiredClick.message.edit).toHaveBeenCalled();
		expect(PacketUtils.sendPacketToBackend).toHaveBeenCalledOnce();
		const [sentContext, sentPacket] = vi.mocked(PacketUtils.sendPacketToBackend).mock.calls[0];
		expect(sentContext).toBe(context);
		expect(sentPacket).toBeInstanceOf(CommandReportUseTokensPacketReq);
		expect(collectors[0].ended).toBe(true);
	});

	function affectionSheet(affectionId: string, endIn: number): AffectionSheet {
		return {
			affectionId,
			endTime: Date.now() + endIn,
			effects: ["fragile"],
			remedies: [
				{
					remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.ANY_INN
				}
			]
		};
	}

	it.each([
		["hurt", 90 * 60_000, "Fin <t:"],
		["hurt", -60_000, "jusqu'à la fin du prochain évènement"],
		["lost", -60_000, "jusqu'au prochain choix de destination"]
	])("shows only the duration or outstanding trigger of %s", async (id, endIn, expected) => {
		let shownEmbed: { toJSON: () => { fields?: { name: string; value: string }[] } } | undefined;
		vi.mocked(DiscordCache.getInteraction).mockReturnValue({
			userLanguage: "fr",
			user,
			editReply: (payload: { embeds: typeof shownEmbed[] }): Promise<null> => {
				shownEmbed = payload.embeds[0];
				return Promise.resolve(null);
			}
		} as never);

		await reportTravelSummary({
			...travelSummaryWithTokens(),
			affectionSheet: {
				...affectionSheet(id, endIn),
				...endIn < 0 ? {
					pendingTrigger: id === "lost" ? AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE : AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END
				} : {}
			}
		}, context);

		const affectionField = shownEmbed?.toJSON().fields?.find(field => field.name === "Affection :");
		expect(affectionField?.value).toContain(expected);
		expect(affectionField?.value).not.toContain("Vous subissez plus de dégâts.");
		expect(affectionField?.value).not.toContain("Lit");
	});

	it("opens the remedies in private and keeps the other buttons usable", async () => {
		const collectors: ReactionCollector[] = [];
		vi.mocked(DiscordCache.getInteraction).mockReturnValue({
			userLanguage: "fr",
			user,
			editReply: (): Promise<unknown> => Promise.resolve(fakeCollectorMessage(collectors))
		} as never);
		await reportTravelSummary({
			...travelSummaryWithTokens(),
			affectionSheet: affectionSheet("hurt", 90 * 60_000)
		}, context);

		const reply = vi.fn().mockResolvedValue(undefined);
		collectors[0].emit("collect", {
			user, customId: "heal", reply
		}, user);
		await wait(0);

		const sheet = (reply.mock.calls[0][0] as { embeds: { toJSON: () => { description: string } }[] }).embeds[0].toJSON().description;
		expect(sheet).toContain("Vous subissez plus de dégâts.");
		expect(sheet).toContain("**Lit** : à l'auberge d'une ville ou dans votre maison");
		expect(sheet).toContain("**Fin naturelle** : <t:");
		expect(PacketUtils.sendPacketToBackend).not.toHaveBeenCalled();
		expect(collectors[0].ended).toBe(false);
	});

	type ShownSummary = {
		fields: { name: string; value: string }[];
		buttons: { custom_id: string; label: string; disabled?: boolean }[];
	};

	async function showSummary(packet: Partial<CommandReportTravelSummaryRes>, collectors: ReactionCollector[] = []): Promise<ShownSummary> {
		const shown: ShownSummary = {
			fields: [],
			buttons: []
		};
		vi.mocked(DiscordCache.getInteraction).mockReturnValue({
			userLanguage: "fr",
			user,
			editReply: (payload: {
				embeds: { toJSON: () => { fields?: ShownSummary["fields"] } }[];
				components?: { toJSON: () => { components: ShownSummary["buttons"] } }[];
			}): Promise<unknown> => {
				shown.fields = payload.embeds[0].toJSON().fields ?? [];
				shown.buttons = payload.components?.[0].toJSON().components ?? [];
				return Promise.resolve(fakeCollectorMessage(collectors));
			}
		} as never);
		await reportTravelSummary({
			...travelSummaryWithTokens(),
			tokens: undefined,
			...packet
		} as CommandReportTravelSummaryRes, context);
		return shown;
	}

	it("keeps the sleeping timer and wake-up cost together, separate from the affection", async () => {
		const shown = await showSummary({
			isInCity: true,
			effect: "sleeping",
			effectDuration: 60 * 60_000,
			effectEndTime: Date.now() + 30 * 60_000,
			wakeUp: { tiredDuration: 4 * 60 * 60_000 },
			affectionSheet: affectionSheet("hurt", 90 * 60_000)
		});
		expect(shown.fields.slice(0, 3).map(field => field.name)).toEqual(["😴 Endormi", "Reprendre la route :", "Affection :"]);
		expect(shown.fields[0].value).toMatch(/Temps restant : <t:\d+:R>/u);
		expect(shown.buttons.map(button => button.custom_id)).toEqual(["wakeUp", "heal"]);
		expect(shown.buttons[1].label).toBe("Voir les remèdes");
	});

	it("offers to reinforce the sail and asks Core on the click", async () => {
		const collectors: ReactionCollector[] = [];
		const shown = await showSummary({ sail: { canReinforce: true } }, collectors);
		expect(shown.buttons).toEqual([expect.objectContaining({ custom_id: "reinforceSail", label: "Renforcer la voile", disabled: false })]);

		collectors[0].emit("collect", {
			user,
			customId: "reinforceSail",
			createdTimestamp: Date.now(),
			update: (): Promise<void> => Promise.resolve(),
			followUp: (): Promise<void> => Promise.reject(new Error("no reply")),
			message: { edit: vi.fn().mockResolvedValue(undefined) }
		}, user);
		await wait(0);
		expect(vi.mocked(PacketUtils.sendPacketToBackend).mock.calls[0][1]).toBeInstanceOf(CommandReportReinforceSailPacketReq);
	});

	it("disables the button of the sail without the materials, telling what is missing", async () => {
		const collectors: ReactionCollector[] = [];
		const shown = await showSummary({ sail: { canReinforce: false } }, collectors);
		expect(shown.buttons).toEqual([expect.objectContaining({ label: "Tissu ou fil insuffisant (2 requis)", disabled: true })]);
		expect(collectors).toHaveLength(0);
	});

	it("offers a sleeping player to wake up, telling the tiredness it gives, and asks Core on the click", async () => {
		const collectors: ReactionCollector[] = [];
		const shown = await showSummary({ wakeUp: { tiredDuration: 4 * 60 * 60_000 } }, collectors);

		expect(shown.buttons).toEqual([expect.objectContaining({ custom_id: "wakeUp", label: "Se réveiller" })]);
		expect(shown.fields.find(field => field.name === "Reprendre la route :")?.value).toContain("Fatigué");

		collectors[0].emit("collect", {
			user,
			customId: "wakeUp",
			createdTimestamp: Date.now(),
			update: (): Promise<void> => Promise.resolve(),
			followUp: (): Promise<void> => Promise.reject(new Error("no reply")),
			message: { edit: vi.fn().mockResolvedValue(undefined) }
		}, user);
		await wait(0);

		expect(vi.mocked(PacketUtils.sendPacketToBackend).mock.calls[0][1]).toBeInstanceOf(CommandReportWakeUpPacketReq);
	});

	it("tells the affection that waking up or setting off would only prolong, instead of the tiredness or the slowness", async () => {
		const wakeUpHint = (await showSummary({
			wakeUp: {
				tiredDuration: 4 * 60 * 60_000,
				prolongedAffection: {
					id: "sick", extension: 2 * 60 * 60_000
				}
			}
		})).fields.find(field => field.name === "Reprendre la route :")?.value.replace(/[\u00a0\u202f]/gu, " ");
		const setOffHint = (await showSummary({
			setOff: {
				healthCost: 45,
				canSetOff: true,
				prolongedAffection: {
					id: "sick", extension: 60 * 60_000
				}
			}
		})).fields.find(field => field.name === "Reprendre la route :")?.value.replace(/[\u00a0\u202f]/gu, " ");

		expect(wakeUpHint).toContain("votre affection **Malade** durera 2 heures de plus");
		expect(wakeUpHint).not.toContain("Fatigué");
		expect(setOffHint).toContain("votre affection **Malade** durera 1 heure de plus");
	});

	it("shows the cost of setting off on sore feet on its button, and asks Core on the click", async () => {
		const collectors: ReactionCollector[] = [];
		const shown = await showSummary({
			setOff: {
				healthCost: 45, canSetOff: true
			}
		}, collectors);

		expect(shown.buttons).toEqual([expect.objectContaining({ custom_id: "setOff", label: `Repartir : 45 ${CrowniclesIcons.unitValues.lostHealth}` })]);
		expect(shown.buttons[0].disabled).toBeFalsy();

		collectors[0].emit("collect", {
			user,
			customId: "setOff",
			createdTimestamp: Date.now(),
			update: (): Promise<void> => Promise.resolve(),
			followUp: (): Promise<void> => Promise.reject(new Error("no reply")),
			message: { edit: vi.fn().mockResolvedValue(undefined) }
		}, user);
		await wait(0);

		expect(vi.mocked(PacketUtils.sendPacketToBackend).mock.calls[0][1]).toBeInstanceOf(CommandReportSetOffPacketReq);
	});

	it("does not expand inherited effects in the travel summary", async () => {
		const shown = await showSummary({
			affectionSheet: {
				affectionId: "infectedWound",
				endTime: Date.now() + 60 * 60_000,
				effects: [],
				remedies: [],
				inheritedFrom: ["injured"]
			}
		});

		const status = shown.fields.find(field => field.name === "Affection :")?.value;
		expect(status).toContain("**Plaie infectée** · Fin <t:");
		expect(status).not.toContain("Gravement blessé");
	});

	it("greys the set off button out with its reason when it would kill the player", async () => {
		const shown = await showSummary({
			setOff: {
				healthCost: 45, canSetOff: false
			}
		});

		expect(shown.buttons).toEqual([expect.objectContaining({ custom_id: "setOff", label: "Repartir : trop peu de vie", disabled: true })]);
		expect(shown.fields.find(field => field.name === "Reprendre la route :")?.value).toContain("pas assez de vie");
	});

	it("replaces the random advice with how to do the current tutorial mission", async () => {
		const editReply = vi.fn().mockResolvedValue(undefined);
		vi.mocked(DiscordCache.getInteraction).mockReturnValue({
			userLanguage: "fr",
			user,
			editReply
		} as never);
		await reportTravelSummary({
			...travelSummaryWithTokens(),
			tokens: undefined,
			onboardingMission: "commandMission"
		}, context);

		const embed = editReply.mock.calls[0][0].embeds[0];
		const advice = embed.data.fields.find((field: { name: string }) => field.name.includes("Conseil"));
		expect(advice.value).toContain("premières missions");
	});
});
