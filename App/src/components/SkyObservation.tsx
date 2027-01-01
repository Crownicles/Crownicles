import { ReactNode } from "react";
import { AppIcons } from "@/src/AppIcons";
import { usePlayerPseudo } from "@/src/collectors/EventOutcomeScreen";
import { BottomSheet } from "@/src/design/BottomSheet";
import { Check } from "@/src/design/FightIcons";
import {
	ActionBanner, JournalEntry
} from "@/src/design/Sections";
import { Story } from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { plainStory } from "@/src/display/Markdown";
import {
	skyIcon, skyRewardEffects, skyStory
} from "@/src/display/Sky";
import { SkyObservationState } from "@/src/store/useSkyObservation";
import { i18n } from "@/src/translations/i18n";

/** What the player sees through their telescope, over the screen they looked up from. */
export function SkyObservationSheet({ observation }: { observation: SkyObservationState }): ReactNode {
	const pseudo = usePlayerPseudo();
	const {
		watching, sky, message, stop
	} = observation;
	if (!watching) {
		return null;
	}
	const story = message ?? (sky ? skyStory(sky) : i18n.t("app:sky.searching"));
	return <BottomSheet onClose={stop} testID="sky-observation">
		<JournalEntry
			plain
			emblem={<TwemojiIcon emoji={sky ? skyIcon(sky) : AppIcons.getIcon("other.telescope")} size={Theme.dimensions.headerIcon} />}
			title={plainStory(i18n.t("commands:sky.title", { pseudo }))}
			effects={skyRewardEffects(sky?.observation?.reward, sky?.observation?.questReward)}
		>
			<Story>{story}</Story>
		</JournalEntry>
		<ActionBanner icon={Check} label={i18n.t("app:sky.putAway")} onPress={stop} />
	</BottomSheet>;
}
