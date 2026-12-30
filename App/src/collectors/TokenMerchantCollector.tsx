import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, View
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, ReactionCollectorDataOf, REPORT_COLLECTOR_DATA_KINDS, REPORT_COLLECTOR_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { AppIcons } from "@/src/AppIcons";
import { Sounds } from "@/src/audio/Sounds";
import { useSecondsLeft } from "@/src/collectors/CollectorPrompt";
import { EventJournal } from "@/src/collectors/EventOutcomeScreen";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import { useAnswerLock } from "@/src/collectors/useAnswerLock";
import { UnitIcon } from "@/src/components/UnitIcon";
import { choiceRole } from "@/src/design/ChoiceRole";
import { ShoppingBag } from "@/src/design/FightIcons";
import { Haptics } from "@/src/design/Haptics";
import {
	Button, Note, Screen
} from "@/src/design/Primitives";
import {
	ActionBanner, ActionStack, Figures
} from "@/src/design/Sections";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { splitLeadingEmoji } from "@/src/design/TwemojiText";
import {
	AMOUNT_UNITS, formatMoney, formatNumber
} from "@/src/display/Amounts";
import { joinFacts } from "@/src/display/Facts";
import { plainStory } from "@/src/display/Markdown";
import { missingMoneyLock } from "@/src/display/MissingMoney";
import { spokenAmount } from "@/src/display/Units";
import { i18n } from "@/src/translations/i18n";

const TOKEN_ICON_SIZE = 30;
const PRICE_ICON_SIZE = 13;

const useStyles = createStyles(colors => ({
	bundles: {
		flexDirection: "row", gap: Theme.spacing.sm, marginTop: Theme.spacing.xl, marginBottom: Theme.spacing.sm
	},
	bundle: {
		flex: 1, minWidth: 0, alignItems: "center", gap: Theme.spacing.xs, paddingVertical: Theme.spacing.lg, paddingHorizontal: Theme.spacing.xs, borderRadius: Theme.radius, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.paper
	},
	bundleChosen: {
		borderColor: colors.gold, backgroundColor: colors.goldWash
	},
	bundleLocked: { opacity: 0.45 },
	amount: {
		fontFamily: Theme.fonts.extraBold, fontSize: Theme.fontSize.title, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	price: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.xs
	},
	priceValue: {
		flexShrink: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted, fontVariant: ["tabular-nums"]
	}
}));

type TokenMerchantData = ReactionCollectorDataOf<typeof REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT>["data"];

/** Tokens sold together, with the position the server expects back when they are bought. */
type Bundle = {
	amount: number; price: number; index: number;
};

function bundlesOf(collector: ReactionCollectorCreation, pricePerToken: number): Bundle[] {
	return collector.reactions.flatMap((reaction, index) => reaction.type === REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY
		? [
			{
				amount: reaction.data.amount, price: reaction.data.amount * pricePerToken, index
			}
		]
		: []);
}

function BundleTile({
	bundle, chosen, disabled, onChoose
}: {
	bundle: Bundle; chosen: boolean; disabled: boolean; onChoose: () => void;
}): ReactNode {
	const styles = useStyles();
	return <Pressable
		{...choiceRole(chosen, { disabled })}
		accessibilityLabel={joinFacts([spokenAmount(bundle.amount, AMOUNT_UNITS.TOKEN), spokenAmount(bundle.price, AMOUNT_UNITS.MONEY)])}
		disabled={disabled}
		onPress={(): void => {
			if (!chosen) {
				Haptics.selection();
				Sounds.play("notch");
			}
			onChoose();
		}}
		style={[
			styles.bundle,
			chosen && styles.bundleChosen,
			disabled && styles.bundleLocked
		]}
		testID={`token-bundle-${bundle.amount}`}
	>
		<UnitIcon unit={AMOUNT_UNITS.TOKEN} size={TOKEN_ICON_SIZE} />
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.amount}>{`×${formatNumber(bundle.amount)}`}</Text>
		<View style={styles.price}>
			<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} numberOfLines={1} adjustsFontSizeToFit style={styles.priceValue}>{formatNumber(bundle.price)}</Text>
			<UnitIcon unit={AMOUNT_UNITS.MONEY} size={PRICE_ICON_SIZE} />
		</View>
	</Pressable>;
}

/** What the purse holds once the bundle is paid for, then the purchase. */
function BundlePurchase({
	bundle, data, pending, onBuy
}: {
	bundle: Bundle; data: TokenMerchantData; pending: boolean; onBuy: () => void;
}): ReactNode {
	const lock = missingMoneyLock(bundle.price, data.playerMoney, AMOUNT_UNITS.MONEY);
	return <>
		{lock
			? null
			: <Figures items={[
				{
					caption: i18n.t("app:city.shop.fields.after"), value: formatNumber(data.playerMoney - bundle.price), unit: AMOUNT_UNITS.MONEY
				}
			]} />}
		<ActionBanner
			icon={ShoppingBag}
			label={i18n.t("app:city.shop.buyFor", { price: formatMoney(bundle.price) })}
			pending={pending}
			onPress={onBuy}
			{...lock ? { lock } : {}}
		/>
	</>;
}

/** How many tokens the merchant sells: a server older than the app does not tell. */
function PurchaseLimits({ data }: { data: TokenMerchantData }): ReactNode {
	return data.maxDaily === undefined || data.maxWeekly === undefined
		? null
		: <Note>{i18n.t("app:adventure.tokens.merchant.limits", {
			daily: data.maxDaily, weekly: data.maxWeekly
		})}</Note>;
}

/** The merchant met on the road: the purse, his bundles side by side with their prices, and a single purchase button for the chosen one. */
export function TokenMerchantCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	const styles = useStyles();
	const [chosenAmount, setChosenAmount] = useState<number>();
	const secondsLeft = useSecondsLeft(collector.endTime);
	const {
		answered, take
	} = useAnswerLock(submitting);
	if (collector.data.type !== REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT) {
		return null;
	}
	const { data } = collector.data;
	const locked = answered || submitting;
	const bundles = bundlesOf(collector, data.pricePerToken);
	const chosen = bundles.find(bundle => bundle.amount === chosenAmount) ?? bundles[0];
	const refuseIndex = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE);
	const answer = (index: number): void => {
		if (take()) {
			onChoose(index);
		}
	};

	return <Screen reading>
		<EventJournal
			reading
			emoji={AppIcons.getIconOrNull("unitValues.token") ?? undefined}
			title={splitLeadingEmoji(i18n.t("app:adventure.tokens.merchant.title")).text}
			story={i18n.t("app:adventure.tokens.merchant.description")}
		/>
		<Figures items={[
			{
				caption: i18n.t("app:city.shop.balance.money"), value: formatNumber(data.playerMoney), unit: AMOUNT_UNITS.MONEY
			},
			{
				caption: i18n.t("app:adventure.tokens.merchant.balance"), value: formatNumber(data.playerTokens), unit: AMOUNT_UNITS.TOKEN
			}
		]} />
		<View style={styles.bundles} accessibilityRole="radiogroup" accessibilityLabel={i18n.t("app:city.shop.quantity")}>
			{bundles.map(bundle => <BundleTile
				key={bundle.index}
				bundle={bundle}
				chosen={bundle === chosen}
				disabled={locked}
				onChoose={(): void => setChosenAmount(bundle.amount)}
			/>)}
		</View>
		<PurchaseLimits data={data} />
		<ActionStack>
			{chosen ? <BundlePurchase bundle={chosen} data={data} pending={locked} onBuy={(): void => answer(chosen.index)} /> : null}
			{refuseIndex >= 0
				? <Button disabled={locked} onPress={(): void => answer(refuseIndex)}>{plainStory(i18n.t("commands:report.tokenMerchant.refuseButton"))}</Button>
				: null}
		</ActionStack>
		<ReplyCountdown secondsLeft={secondsLeft} pending={locked} />
	</Screen>;
}
