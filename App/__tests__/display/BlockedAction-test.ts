import { changeLanguage } from "i18next";
import { Blocked } from "ws-packets/src/fromServer/common/Blocked";
import { blockedAnswerMessage } from "@/src/display/BlockedAction";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import app from "../../../Lang/fr/app.json";
import error from "../../../Lang/fr/error.json";

function blocked(...reasons: string[]): string {
	return blockedAnswerMessage({
		packetName: Blocked.wireName, packet: Object.assign(new Blocked(), { reasons })
	});
}

describe("an action refused because another one waits", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
		applyServerBundle({
			language: "fr",
			namespaces: {
				app, error
			},
			icons: {},
			rules: fakeGameRules
		});
	});
	it("names what the player has to settle first", () => {
		expect(blocked("chooseDestination")).toContain("choix de la destination");
	});
	it("says as such that requests come too fast", () => {
		expect(blocked("cooldown")).toBe("Vous envoyez des commandes trop vite !");
	});
	it("stays vague rather than show a reason it does not know", () => {
		expect(blocked("fromTheFuture")).toBe("Une action est en attente");
	});
});
