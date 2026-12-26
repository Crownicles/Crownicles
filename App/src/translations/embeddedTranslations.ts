import advices from "../../../Lang/fr/advices.json";
import app from "../../../Lang/fr/app.json";
import germanApp from "../../../Lang/de/app.json";
import englishApp from "../../../Lang/en/app.json";
import spanishApp from "../../../Lang/es/app.json";
import indonesianApp from "../../../Lang/id/app.json";
import italianApp from "../../../Lang/it/app.json";
import portugueseApp from "../../../Lang/pt/app.json";
import bot from "../../../Lang/fr/bot.json";
import commands from "../../../Lang/fr/commands.json";
import error from "../../../Lang/fr/error.json";
import events from "../../../Lang/fr/events.json";
import items from "../../../Lang/fr/items.json";
import models from "../../../Lang/fr/models.json";
import smallEvents from "../../../Lang/fr/smallEvents.json";
import smallEventsSceneries from "../../../Lang/fr/smallEventsSceneries.json";
import { Language } from "@/src/translations/Language";

/** The app's own words in every language, for what it says before the server's texts arrive; the game's are only shipped in French. */
export const embeddedTranslations: Record<Language, Record<string, object>> = {
	fr: {
		advices,
		app,
		bot,
		commands,
		error,
		events,
		items,
		models,
		smallEvents,
		smallEventsSceneries
	},
	de: { app: germanApp },
	en: { app: englishApp },
	es: { app: spanishApp },
	id: { app: indonesianApp },
	it: { app: italianApp },
	pt: { app: portugueseApp }
};
