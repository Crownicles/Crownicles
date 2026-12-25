import { ReactNode } from "react";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { Language } from "@/src/translations/Language";

const FLAG_SIZE = 24;

/** The flag the game gives each of its languages, on Discord as here. */
export function LanguageFlag({
	language, size = FLAG_SIZE
}: {
	language: Language; size?: number;
}): ReactNode {
	return <TwemojiIcon emoji={AppIcons.getIcon(`languages.${language}`)} size={size} />;
}
