import { ReactNode } from "react";
import {
	StyleSheet, View
} from "react-native";
import { Note } from "@/src/design/Primitives";
import {
	ActionBanner, Effects
} from "@/src/design/Sections";
import { Check } from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { CelebrationModal } from "@/src/components/UnlockCelebration";
import {
	amountEffect, presentEffects
} from "@/src/display/OutcomeEffects";
import {
	UnreadRoyalLetter, useReadRoyalLetter
} from "@/src/store/RoyalLetterStore";
import { gameRules } from "@/src/rules/GameRules";
import { i18n } from "@/src/translations/i18n";

const styles = StyleSheet.create({
	rank: { alignItems: "center" },
	gifts: {
		alignItems: "center", marginBottom: Theme.spacing.lg
	}
});

/** Core has already credited the gifts: the letter is where the player sees them, with their place in the contest. */
export function RoyalLetter({ unread }: { unread: UnreadRoyalLetter }): ReactNode {
	const read = useReadRoyalLetter();
	const { letter } = unread;
	const { journeyLevels } = gameRules();
	const close = (): void => read(unread);
	const gifts = presentEffects([
		amountEffect(i18n.t("app:adventure.event.fields.tokens"), letter.tokens, { gain: "token" }),
		amountEffect(i18n.t("app:adventure.event.fields.money"), letter.money, { gain: "money" }),
		amountEffect(i18n.t("app:adventure.event.fields.gems"), letter.gems, { gain: "gem" })
	]);
	return <CelebrationModal
		onClose={close}
		icon="other.royalLetter"
		eyebrow={i18n.t("app:contest.letter.eyebrow", {
			letter: letter.letter, letters: letter.letters
		})}
		title={i18n.t("app:contest.letter.title")}
		description={i18n.t(`notifications:royalMail.letters.${letter.letter}`, {
			fightLevel: journeyLevels.fights, guildLevel: journeyLevels.guild
		})}
		testID="royal-letter"
	>
		{gifts.length > 0 ? <View style={styles.gifts}><Effects items={gifts} /></View> : null}
		{letter.ranking
			? <View style={styles.rank}><Note>{i18n.t("app:contest.letter.rank", letter.ranking)}</Note></View>
			: null}
		<ActionBanner icon={Check} label={i18n.t("app:contest.letter.continue")} onPress={close} testID="royal-letter-continue" />
	</CelebrationModal>;
}
