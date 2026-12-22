import { changeLanguage } from "i18next";
import { GameNotice } from "ws-packets/src/fromServer/common/GameNoticeRes";
import { PetFood } from "ws-packets/src/objects/PetFood";
import { UNAVAILABILITY_CAUSES } from "ws-packets/src/objects/CommandRejection";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import { noticeText } from "@/src/display/GameNotices";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import app from "../../../Lang/fr/app.json";
import commands from "../../../Lang/fr/commands.json";
import error from "../../../Lang/fr/error.json";
import models from "../../../Lang/fr/models.json";
import notifications from "../../../Lang/fr/notifications.json";

const NOTICES: [GameNotice, string, RegExp][] = [
	[
		{
			type: "petReceived", petTypeId: 1, petSex: "f", place: "shelter"
		},
		"Un nouveau familier",
		/refuge de la guilde/u
	],
	[
		{
			type: "guildLevelUp", guildName: "Aurore", level: 12
		},
		"Votre guilde monte de niveau",
		/niveau 12/u
	],
	[
		{
			type: "missionsExpired", count: 2
		},
		"2 missions ont expiré",
		/missions/u
	],
	[
		{
			type: "islandFainted", moneyLost: 50, guildPointsLost: 3
		},
		"Vous avez perdu connaissance sur l'île",
		/50.*Points de guilde perdus : 3/u
	],
	[
		{
			type: "islandFainted", moneyLost: 50, guildPointsLost: 0
		},
		"Vous avez perdu connaissance sur l'île",
		/Argent perdu : 50[^.]*\.$/u
	],
	[
		{
			type: "guildFoodReceived", food: PetFood.CANDY, quantity: 2
		},
		"Votre guilde a reçu de la nourriture",
		/a reçu 2/u
	],
	[
		{
			type: "guildFoodLost", food: PetFood.CANDY, quantity: 2
		},
		"Le garde-manger de la guilde est plein",
		/jetée/u
	]
];

describe("what happens on the side, written with the French translations", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
		applyServerBundle({
			language: "fr",
			namespaces: {
				app, commands, error, models, notifications
			},
			icons: {
				pets: { 1: { emoteFemale: "🐕" } },
				unitValues: {
					money: "💰", xp: "⭐"
				},
				foods: { commonFood: "🍬" },
				missions: { expired: "📤" },
				effects: { confounded: "😖" },
				notifications: { types: { petExpedition: "🐾" } },
				announcements: { trophy: "🏆" }
			},
			rules: fakeGameRules
		});
	});

	it.each(NOTICES)("tells $type in full words", (notice, title, subtitle) => {
		const text = noticeText(notice);
		expect(text.title).toBe(title);
		expect(text.subtitle).toMatch(subtitle);
		expect(text.subtitle).not.toMatch(/\*\*|\{|EMOTE/u);
		expect(text.icon).toBeTruthy();
	});

	it("says why the game answers nobody", () => {
		const message = (cause: typeof UNAVAILABILITY_CAUSES[keyof typeof UNAVAILABILITY_CAUSES]): string => commandRejectionMessage({
			type: "unavailable", cause
		});
		expect(message("maintenance")).toMatch(/maintenance/u);
		expect(message("reset")).toMatch(/réinitialisation/u);
		expect(message("banned")).toBe("Vous avez été banni du jeu.");
		expect(message("internal")).toBe("Le jeu a rencontré un problème. Réessayez dans un instant.");
	});
});
