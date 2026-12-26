import {
	ReactNode, useState
} from "react";
import { useRouter } from "expo-router";
import { Page } from "@/src/design/DetailScreen";
import {
	ExpandableList, OptionRow, Refusal, Standing
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { Theme } from "@/src/design/Theme";
import { AppIcons } from "@/src/AppIcons";
import { i18n } from "@/src/translations/i18n";
import {
	LANGUAGE_NAMES, LanguageChoice, languagePreference, PHONE_LANGUAGE
} from "@/src/translations/AppLanguage";
import { chooseLanguage } from "@/src/translations/LanguageChange";
import { LanguageFlag } from "@/src/components/LanguageFlag";
import { Language } from "@/src/translations/Language";
import { useDevicePreference } from "@/src/preferences/DevicePreference";

/** The new language redraws this very page: the choice is seen at once, and undone from the same list. */
export default function LanguageSettings(): ReactNode {
	const router = useRouter();
	const choice = useDevicePreference(languagePreference);
	const [pending, setPending] = useState<LanguageChoice | null>(null);
	const [failed, setFailed] = useState(false);
	const choose = (chosen: LanguageChoice): void => {
		setPending(chosen);
		setFailed(false);
		chooseLanguage(chosen)
			.catch((error: unknown) => {
				console.warn("The language could not be changed:", error);
				setFailed(true);
			})
			.finally(() => setPending(null));
	};
	const option = (value: LanguageChoice, label: string, emblem?: ReactNode): ReactNode => <OptionRow
		key={value}
		label={label}
		{...emblem ? { emblem } : {}}
		selected={choice === value}
		pending={pending === value}
		onPress={(): void => choose(value)}
		testID={`language-${value}`}
	/>;
	return <Page
		onClose={router.back}
		heading={<Standing
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("commands.language")} size={Theme.dimensions.headerIcon} />}
			caption={i18n.t("app:settings.title")}
			title={i18n.t("app:settings.language.label")}
			subtitle={i18n.t("app:settings.language.independent")}
		/>}
	>
		<ExpandableList>
			{option(PHONE_LANGUAGE, i18n.t("app:settings.language.phone"))}
			{(Object.keys(LANGUAGE_NAMES) as Language[]).map(language => option(language, LANGUAGE_NAMES[language], <LanguageFlag language={language} />))}
		</ExpandableList>
		{failed ? <Refusal>{i18n.t("app:settings.language.failed")}</Refusal> : null}
	</Page>;
}
