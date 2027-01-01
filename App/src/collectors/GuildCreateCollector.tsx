import { ReactNode } from "react";
import {
	Text, View
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, GUILD_DATA_KINDS, ReactionCollectorData, ReactionCollectorDataOf
} from "ws-packets/src/fromServer/collectors";
import { AppIcons } from "@/src/AppIcons";
import { Note } from "@/src/design/Primitives";
import { QuestionSheet } from "@/src/design/Sections";
import {
	Check, LogOut, LucideIcon
} from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { createStyles } from "@/src/design/ThemeContext";
import { CollectorDecision } from "@/src/collectors/CollectorPrompt";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { i18n } from "@/src/translations/i18n";

const GUILD_EMBLEM_SIZE = 40;

const useStyles = createStyles(colors => ({
	preview: {
		alignItems: "center", gap: Theme.spacing.sm, paddingVertical: Theme.spacing.xl, paddingHorizontal: Theme.spacing.lg, borderRadius: Theme.radius, backgroundColor: colors.paper
	},
	previewCaption: {
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.eyebrow,
		lineHeight: Theme.lineHeight.eyebrow,
		letterSpacing: Theme.letterSpacing.eyebrow,
		textTransform: "uppercase",
		textAlign: "center",
		color: colors.muted
	},
	previewText: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body, textAlign: "center", color: colors.ink
	}
}));

function departureLabel(dissolves: boolean): string {
	return i18n.t(dissolves ? "app:guild.dissolve" : "app:guild.leave");
}

function isKick(data: ReactionCollectorData): boolean {
	return data.type === GUILD_DATA_KINDS.MEMBER && data.data.action === "kick";
}

/** The action the confirmation is about, named on the button rather than a bare "confirm". */
function acceptAction(data: ReactionCollectorData): {
	label?: string; icon?: LucideIcon; danger?: boolean;
} {
	if (data.type === GUILD_DATA_KINDS.INVITE) {
		return { label: i18n.t("app:guild.acceptInvitation") };
	}
	if (data.type === GUILD_DATA_KINDS.DESCRIPTION) {
		return {
			label: i18n.t("app:pet.care.save"), icon: Check
		};
	}
	if (data.type === GUILD_DATA_KINDS.LEAVE) {
		return {
			label: departureLabel(data.data.isGuildDestroyed), icon: LogOut, danger: true
		};
	}
	return isKick(data)
		? {
			label: i18n.t("app:guild.memberControls.kick"), icon: LogOut, danger: true
		}
		: {};
}

/** The description as the guild's visitors will read it. */
function DescriptionPreview({ description }: { description: string }): ReactNode {
	const styles = useStyles();
	return <View style={styles.preview}>
		<Text style={styles.previewCaption}>{i18n.t("app:guild.descriptionPreview")}</Text>
		<Text style={styles.previewText}>{description}</Text>
	</View>;
}

function guildConfirmationTitle(data: ReactionCollectorData): string {
	if (data.type === GUILD_DATA_KINDS.INVITE) {
		return i18n.t("app:guild.invitation");
	}
	if (data.type === GUILD_DATA_KINDS.MEMBER) {
		return i18n.t(`app:guild.memberControls.${data.data.action}`);
	}
	if (data.type === GUILD_DATA_KINDS.LEAVE) {
		return departureLabel(data.data.isGuildDestroyed);
	}
	return i18n.t("app:guild.confirmDescription");
}

function GuildDepartureDetails({ data }: { data: ReactionCollectorDataOf<typeof GUILD_DATA_KINDS.LEAVE> }): ReactNode {
	return <>
		<Note>{i18n.t(data.data.isGuildDestroyed ? "app:guild.dissolveForAll" : "app:guild.leaveWarning", { name: data.data.guildName })}</Note>
		{data.data.memberName ? <Note>{i18n.t("app:guild.nextChief", { name: data.data.memberName })}</Note> : null}
	</>;
}

function invitationText({
	guildName, guildLevel, inviterName
}: ReactionCollectorDataOf<typeof GUILD_DATA_KINDS.INVITE>["data"]): string {
	return inviterName !== undefined && guildLevel !== undefined
		? i18n.t("app:guild.invitedBy", {
			inviter: inviterName, guild: guildName, level: guildLevel
		})
		: i18n.t("app:guild.confirmInvitation", { guild: guildName });
}

const MEMBER_ACTION_TEXTS = {
	kick: "app:guild.confirmKick", promote: "app:guild.confirmPromote", demote: "app:guild.confirmMember"
} as const;

function GuildConfirmationDetails({ data }: { data: ReactionCollectorData }): ReactNode {
	if (data.type === GUILD_DATA_KINDS.INVITE) {
		return <Note>{invitationText(data.data)}</Note>;
	}
	if (data.type === GUILD_DATA_KINDS.MEMBER) {
		return <Note>{i18n.t(MEMBER_ACTION_TEXTS[data.data.action], {
			member: data.data.memberName ?? i18n.t("error:unknownPlayer"), guild: data.data.guildName
		})}</Note>;
	}
	if (data.type === GUILD_DATA_KINDS.DESCRIPTION) {
		return <DescriptionPreview description={data.data.description} />;
	}
	if (data.type === GUILD_DATA_KINDS.LEAVE) {
		return <GuildDepartureDetails data={data} />;
	}
	return null;
}

export function GuildCreateCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
}): ReactNode {
	const {
		answer, locked, secondsLeft
	} = useCollectorAnswer(collector, onChoose, submitting);
	const refuse = (): void => answer(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE));
	const action = acceptAction(collector.data);
	const emblem = AppIcons.getIconOrNull("guild.icon");
	return <QuestionSheet
		caption={i18n.t("app:guild.eyebrow")}
		title={guildConfirmationTitle(collector.data)}
		onClose={refuse}
		{...emblem ? { emblem: <TwemojiIcon emoji={emblem} size={GUILD_EMBLEM_SIZE} /> } : {}}
	>
		<GuildConfirmationDetails data={collector.data} />
		<CollectorDecision
			collector={collector}
			onChoose={answer}
			submitting={locked}
			{...action.label ? { acceptLabel: action.label } : {}}
			{...action.icon ? { acceptIcon: action.icon } : {}}
			{...action.danger ? { danger: true } : {}}
			{...collector.data.type === GUILD_DATA_KINDS.INVITE ? { cancelLabel: i18n.t("app:guild.declineInvitation") } : {}}
		/>
		{collector.data.type === GUILD_DATA_KINDS.INVITE ? <ReplyCountdown secondsLeft={secondsLeft} /> : null}
	</QuestionSheet>;
}
