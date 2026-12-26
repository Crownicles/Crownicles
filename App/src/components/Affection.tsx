import {
	ReactNode, useState
} from "react";
import {
	AffectionNotice, AffectionSheet, REMEDY_SOURCES
} from "ws-packets/src/objects/Affection";
import { useAfterDismissal } from "@/src/design/useAfterDismissal";
import {
	Card, EntryRow, ExpandableEntry, ExpandableList, LockHint
} from "@/src/design/Sections";
import {
	Note, SectionHeader, StoryNote
} from "@/src/design/Primitives";
import { Clock3 } from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	affectionEffects, affectionIcon, affectionName, affectionTimeLeft, noticeCaption, RemedyLine, remedyLines
} from "@/src/display/Affections";
import { gameRules } from "@/src/rules/GameRules";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";
import { useOpenOtherTabPage } from "@/src/navigation/TabPages";
import { i18n } from "@/src/translations/i18n";

export function AffectionEmblem({ affectionId }: { affectionId: string }): ReactNode {
	const icon = affectionIcon(affectionId);
	return icon ? <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> : null;
}

/** Where a remedy is taken, when the app has a screen for it: the row then leads there. */
export type RemedyRoute = (remedy: RemedyLine) => (() => void) | undefined;

function RemedyRow({
	remedy, routeTo
}: {
	remedy: RemedyLine; routeTo: RemedyRoute | undefined;
}): ReactNode {
	const go = remedy.ready ? routeTo?.(remedy) : undefined;
	return <EntryRow
		{...remedy.icon ? { emblem: <TwemojiIcon emoji={remedy.icon} size={Theme.dimensions.headerIcon} /> } : {}}
		title={remedy.name}
		subtitle={remedy.source}
		{...remedy.ready ? { end: i18n.t("app:affection.atHand") } : {}}
		{...go ? { onPress: go } : {}}
	/>;
}

/** Everything the player should know of their affection: what it does, until when, and how to be rid of it from here. */
export function AffectionDetails({
	sheet, currentTime, routeTo
}: {
	sheet: AffectionSheet; currentTime: number; routeTo?: RemedyRoute;
}): ReactNode {
	const remedies = remedyLines(sheet, currentTime);
	return <>
		{sheet.inheritedFrom?.map(affectionId => <LockHint key={affectionId} lock={{
			reason: i18n.t("app:affection.inherited", { affection: affectionName(affectionId) }), icon: Clock3
		}} />)}
		{affectionEffects(sheet).map(effect => <StoryNote key={effect}>{effect}</StoryNote>)}
		{remedies.length > 0
			? <>
				<SectionHeader>{i18n.t("app:affection.remedies")}</SectionHeader>
				<ExpandableList>{remedies.map(remedy => <RemedyRow key={remedy.name} remedy={remedy} routeTo={routeTo} />)}</ExpandableList>
			</>
			: null}
		{sheet.easedByHealthPotions && sheet.endTime > currentTime
			? <Note>{i18n.t("app:affection.healthPotions", { count: gameRules().affections.healthPotionMinutesPerPoint })}</Note>
			: null}
	</>;
}

/** A remedy the player carries is drunk from the inventory, wherever they are. */
export function useInventoryRemedyRoute(): RemedyRoute {
	const openOtherTabPage = useOpenOtherTabPage();
	return remedy => remedy.at === REMEDY_SOURCES.INVENTORY ? (): void => openOtherTabPage("/profile/inventory") : undefined;
}

type AffectionRowProps = {
	sheet: AffectionSheet;

	/** What the closed row says under the name, given the current time. */
	caption: (currentTime: number) => string;
};

/** The affection on one row, whose details rise over the screen. */
function AffectionRow({
	sheet, caption
}: AffectionRowProps): ReactNode {
	const [expanded, setExpanded] = useState(false);
	const currentTime = useCurrentTime(CLOCK_INTERVALS.MINUTE_MS);
	const inventoryRoute = useInventoryRemedyRoute();
	const departure = useAfterDismissal();
	const routeTo: RemedyRoute = remedy => {
		const go = inventoryRoute(remedy);
		return go && ((): void => {
			departure.defer(go);
			setExpanded(false);
		});
	};
	return <ExpandableEntry
		emblem={<AffectionEmblem affectionId={sheet.affectionId} />}
		label={affectionName(sheet.affectionId)}
		caption={caption(currentTime)}
		expanded={expanded}
		onToggle={(): void => setExpanded(!expanded)}
		onDismissed={departure.onDismissed}
		testID="affection-details"
	>
		<AffectionDetails sheet={sheet} currentTime={currentTime} routeTo={routeTo} />
	</ExpandableEntry>;
}

/** The affection the player lives with, a tap away from its remedies. */
export function AffectionCard({ sheet }: { sheet: AffectionSheet }): ReactNode {
	return <Card><AffectionRow sheet={sheet} caption={(currentTime): string => affectionTimeLeft(sheet, currentTime)} /></Card>;
}

/** An affection that just fell on the player, told where its cause is told. */
export function AffectionNoticeCard({ notice }: { notice: AffectionNotice }): ReactNode {
	return <Card><AffectionRow sheet={notice.sheet} caption={(currentTime): string => noticeCaption(notice, currentTime)} /></Card>;
}
