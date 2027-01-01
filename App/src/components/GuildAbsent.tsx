import {
	ReactNode, useState
} from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { gameRules } from "@/src/rules/GameRules";
import { GuildCreation } from "@/src/components/Guild";
import { GuildBannerEmblem } from "@/src/components/GuildBanner";
import {
	ActionBanner, Lock
} from "@/src/design/Sections";
import {
	FAREWELL_TONES, FarewellPage, FarewellTip, FarewellTips
} from "@/src/design/Farewell";
import {
	Coins, Flag, Gift, PawPrint, Shield, UserPlus
} from "@/src/design/FightIcons";
import { formatMoney } from "@/src/display/Amounts";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { useLayout } from "@/src/design/Layout";
import { i18n } from "@/src/translations/i18n";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(() => ({
	actions: {
		gap: 12, marginBottom: Theme.spacing.xl
	}
}));

function perks(): FarewellTip[] {
	return [
		{
			icon: Gift, text: i18n.t("app:guild.absent.dailyBonus"), tone: FAREWELL_TONES.GAIN
		},
		{
			icon: Shield, text: i18n.t("app:guild.absent.domain"), tone: FAREWELL_TONES.GAIN
		},
		{
			icon: PawPrint, text: i18n.t("app:guild.absent.shelter"), tone: FAREWELL_TONES.GAIN
		}
	];
}

function creationLock(money: number | undefined, price: number): Lock | undefined {
	if (money === undefined || money >= price) {
		return undefined;
	}
	return {
		reason: i18n.t("app:city.locks.missingMoney", { amount: formatMoney(price - money) }), icon: Coins
	};
}

/** No guild yet: what one brings, then founding one or looking for one to join. */
export function GuildAbsent(): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const router = useRouter();
	const profile = usePlayerProfile();
	const [creating, setCreating] = useState(false);

	// The guilds that recruit are already beside it.
	const { panes } = useLayout();
	const price = gameRules().guild.creationPrice;
	const lock = creationLock(profile.status === "ready" ? profile.data.money : undefined, price);
	return <>
		<FarewellPage
			emblem={<GuildBannerEmblem />}
			eyebrow={i18n.t("app:guild.eyebrow")}
			eyebrowColor={colors.goldInk}
			title={i18n.t("app:guild.absent.title")}
			description={i18n.t("app:guild.absent.description")}
		/>
		<View style={styles.actions}>
			{panes ? null : <ActionBanner icon={UserPlus} label={i18n.t("app:guild.absent.join")} onPress={(): void => router.push("/guild/join")} />}
			<ActionBanner
				quiet={!panes}
				icon={Flag}
				label={i18n.t("app:guild.absent.createWithCost", { price: formatMoney(price) })}
				onPress={(): void => setCreating(true)}
				{...lock ? { lock } : {}}
			/>
			{creating ? <GuildCreation /> : null}
		</View>
		<FarewellTips title={i18n.t("app:guild.absent.perks")} tips={perks()} />
	</>;
}
