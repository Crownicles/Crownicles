import {
	ReactNode, useState
} from "react";
import { FromClientPacket } from "ws-packets/src/fromClient/FromClientPacket";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import {
	GuildInviteReq, GuildInvitePlayerReq, GuildKickReq, GuildPromoteReq, GuildDemoteReq
} from "ws-packets/src/fromClient/GuildManagementReq";
import { JoinBoatReq } from "ws-packets/src/fromClient/PlayerUtilityReq";
import { GuildCommandRes } from "ws-packets/src/fromServer/guild/GuildRes";
import { PlayerUtilityRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { PlayerNotFound } from "ws-packets/src/fromServer/common/PlayerNotFound";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import {
	GuildData, GuildMember
} from "ws-packets/src/objects/Guild";
import { PLAYER_SEARCH_PURPOSES } from "ws-packets/src/objects/PlayerSearch";
import {
	CommandMenu, useCommandMenus
} from "@/src/store/useInventoryMenus";
import { useOwnGuild } from "@/src/store/useGuild";
import { CLAIMABLES_TICK_MS } from "@/src/store/useClaimables";
import { useCurrentTime } from "@/src/store/useCurrentTime";
import { gameRules } from "@/src/rules/GameRules";
import {
	Button, ButtonRow, Note
} from "@/src/design/Primitives";
import {
	ActionBanner, ActionStack, EntryRow, ExpandableList, Lock, Refusal
} from "@/src/design/Sections";
import {
	Plus, UserPlus, Waves
} from "@/src/design/FightIcons";
import { useColors } from "@/src/design/ThemeContext";
import { useAfterDismissal } from "@/src/design/useAfterDismissal";
import { PlayerSearch } from "@/src/components/PlayerSearch";
import { TextField } from "@/src/design/Inputs";
import { FormBlock } from "@/src/design/KeyboardAvoidance";
import { isGuildBonusReady } from "@/src/display/GuildBonus";
import { guildPacketRefusal } from "@/src/collectors/GuildOutcome";
import { utilityPacketRefusal } from "@/src/collectors/PlayerUtilityCollector";
import { i18n } from "@/src/translations/i18n";

const MEMBER_MENUS = {
	INVITE: {
		request: GuildInviteReq, emptyPacket: PlayerNotFound, emptyMessage: "app:profile.notFound", outcomePackets: [GuildCommandRes], refusal: guildPacketRefusal
	},
	KICK: {
		request: GuildKickReq, emptyPacket: PlayerNotFound, emptyMessage: "app:profile.notFound", outcomePackets: [GuildCommandRes], refusal: guildPacketRefusal
	},
	PROMOTE: {
		request: GuildPromoteReq, emptyPacket: PlayerNotFound, emptyMessage: "app:profile.notFound", outcomePackets: [GuildCommandRes], refusal: guildPacketRefusal
	},
	DEMOTE: {
		request: GuildDemoteReq, emptyPacket: PlayerNotFound, emptyMessage: "app:profile.notFound", outcomePackets: [GuildCommandRes], refusal: guildPacketRefusal
	},
	BOAT: {
		request: JoinBoatReq, emptyPacket: PlayerNotFound, emptyMessage: "app:profile.notFound", outcomePackets: [PlayerUtilityRes], refusal: utilityPacketRefusal
	}
} satisfies Record<string, CommandMenu>;

/** What a member's sheet lets the player ask: it folds back first, since iOS loses a window opened over another. */
export type MemberActions = {
	pending: boolean;
	onDismissed: () => void;
	ask: (menu: CommandMenu, request?: FromClientPacket) => void;
};

/** One request at a time for the whole list, whose refusal outlives the sheet it was asked from. */
export function useMemberActions(collapse: () => void): MemberActions & { message: string | null } {
	const {
		pending, message, open
	} = useCommandMenus();
	const confirmation = useAfterDismissal();
	return {
		pending,
		message,
		onDismissed: confirmation.onDismissed,
		ask: (menu, request): void => {
			confirmation.defer(() => {
				open(menu, request).catch(console.error);
			});
			collapse();
		}
	};
}

/** The crossing is offered where the player sees someone already sailing, rather than in a menu of its own. */
export function GuildBoatBoarding({
	member, actions
}: {
	member: GuildMember; actions: MemberActions;
}): ReactNode {
	if (!member.islandStatus.isOnBoat || member.isSelf) {
		return null;
	}
	const lock: Lock | undefined = member.islandStatus.cannotBeJoinedOnBoat ? { reason: i18n.t("app:guild.boatLock") } : undefined;
	return <ActionBanner
		icon={Waves}
		label={i18n.t("app:utilities.boat")}
		pending={actions.pending}
		{...lock ? { lock } : {}}
		onPress={(): void => actions.ask(MEMBER_MENUS.BOAT)}
		testID={`guild-boat-${member.id}`}
	/>;
}

function playerIsChief(guild: GuildData): boolean {
	return guild.members.some(entry => entry.isSelf && entry.id === guild.chiefId);
}

/** Core lets the chief and the elder invite. */
function mayInvite(guild: GuildData): boolean {
	return guild.members.some(entry => entry.isSelf && (entry.id === guild.chiefId || entry.id === guild.elderId));
}

function guildIsFull(guild: GuildData): boolean {
	return guild.members.length >= gameRules().guild.maxMembers;
}

/** On a server that cannot find a player by name, they are named by their rank. */
function GuildInvitationByRank(): ReactNode {
	const [rank, setRank] = useState("");
	const {
		pending, message, open, clearMessage
	} = useCommandMenus();
	const rankValue = Number(rank);
	const missingRank = !Number.isSafeInteger(rankValue) || rankValue <= 0;
	return <FormBlock>
		<TextField label={i18n.t("app:guild.inviteRank")} value={rank} onChangeText={(value): void => {
			setRank(value);
			clearMessage();
		}} keyboardType="number-pad" editable={!pending} refusal={message} />
		<ActionBanner
			icon={UserPlus}
			label={i18n.t("app:guild.sendInvitation")}
			pending={pending}
			{...missingRank ? { lock: { reason: i18n.t("app:guild.inviteRankMissing") } } : {}}
			onPress={(): void => {
				open(MEMBER_MENUS.INVITE, makeFromClientPacket(GuildInviteReq, { rank: rankValue })).catch(console.error);
			}}
			testID="guild-invite"
		/>
	</FormBlock>;
}

function GuildInvitationByName({ minLength }: { minLength: number }): ReactNode {
	const {
		pending, message, open
	} = useCommandMenus();
	return <>
		{message ? <Refusal>{message}</Refusal> : null}
		<PlayerSearch
			purpose={PLAYER_SEARCH_PURPOSES.GUILD_INVITE}
			minLength={minLength}
			action={i18n.t("app:guild.inviteAction")}
			pending={pending}
			onChoose={({ playerRef }): void => {
				open(MEMBER_MENUS.INVITE, makeFromClientPacket(GuildInvitePlayerReq, { playerRef })).catch(console.error);
			}}
		/>
	</>;
}

/** Why the player invites no one into their guild, or null when they may. */
function invitationRefusal(guild: GuildData): string | null {
	if (!mayInvite(guild)) {
		return i18n.t("app:guild.forbidden");
	}
	return guildIsFull(guild) ? i18n.t("app:guild.memberErrors.full") : null;
}

/** A newcomer starts the wait for the shared bonus over: worth a word only while there is a bonus to lose. */
function GuildBonusAtStake({ guild }: { guild: GuildData }): ReactNode {
	const now = useCurrentTime(CLAIMABLES_TICK_MS);
	return guild.membership && isGuildBonusReady(guild.membership, now)
		? <Note>{i18n.t("app:guild.inviteBonusReady")}</Note>
		: null;
}

/** Looking for the players to invite, on a page of its own. */
export function GuildInvitation({ guild }: { guild: GuildData }): ReactNode {
	const refusal = invitationRefusal(guild);
	if (refusal) {
		return <Note>{refusal}</Note>;
	}
	const { playerSearch } = gameRules();
	return <>
		{playerSearch ? <GuildInvitationByName minLength={playerSearch.minLength} /> : <GuildInvitationByRank />}
		<Note>{i18n.t("app:guild.inviteHint")}</Note>
		<GuildBonusAtStake guild={guild} />
	</>;
}

/** Under the members, the way to make them more numerous; a full guild says so instead of opening the search. */
export function GuildInvitationLink({
	guild, onOpen
}: {
	guild: GuildData; onOpen: () => void;
}): ReactNode {
	const colors = useColors();
	if (!mayInvite(guild)) {
		return null;
	}
	const full = guildIsFull(guild);
	return <ActionStack><ExpandableList><EntryRow
		emblem={<Plus size={20} color={colors.ink} />}
		title={i18n.t("app:guild.invite")}
		{...full ? { subtitle: i18n.t("app:guild.memberErrors.full") } : {}}
		disabled={full}
		onPress={onOpen}
	/></ExpandableList></ActionStack>;
}

/** A chief or an elder with room left invites, straight from their profile, a player met in a ranking. */
export function GuildInvitePlayer({
	playerRef, profile
}: {
	playerRef: string; profile: ProfileRes;
}): ReactNode {
	const state = useOwnGuild();
	const {
		pending, message, open
	} = useCommandMenus();
	const guild = state.status === "ready" ? state.data.data : undefined;
	if (!guild || !mayInvite(guild) || guildIsFull(guild)) {
		return null;
	}
	const lock: Lock | undefined = profile.guild ? { reason: i18n.t("app:guild.memberErrors.alreadyMember") } : undefined;
	return <>
		{message ? <Refusal>{message}</Refusal> : null}
		<ActionBanner
			icon={UserPlus}
			label={i18n.t("app:guild.inviteInto", { guild: guild.name })}
			pending={pending}
			{...lock ? { lock } : {}}
			onPress={(): void => {
				open(MEMBER_MENUS.INVITE, makeFromClientPacket(GuildInvitePlayerReq, { playerRef })).catch(console.error);
			}}
			testID="profile-guild-invite"
		/>
		{lock ? null : <GuildBonusAtStake guild={guild} />}
	</>;
}

/** The chief's levers on one member, shown inside that member's own row rather than behind a separate screen. */
export function GuildMemberControls({
	member, guild, actions
}: {
	member: GuildMember; guild: GuildData; actions: MemberActions;
}): ReactNode {
	const isElder = member.id === guild.elderId;
	if (member.isSelf || !playerIsChief(guild)) {
		return null;
	}
	return <ButtonRow>
		<Button disabled={actions.pending} onPress={(): void => isElder
			? actions.ask(MEMBER_MENUS.DEMOTE)
			: actions.ask(MEMBER_MENUS.PROMOTE, makeFromClientPacket(GuildPromoteReq, { rank: member.rank }))}
		>{i18n.t(isElder ? "app:guild.memberControls.demote" : "app:guild.memberControls.promote")}</Button>
		<Button variant="danger" disabled={actions.pending} onPress={(): void => actions.ask(MEMBER_MENUS.KICK, makeFromClientPacket(GuildKickReq, { rank: member.rank }))}>{i18n.t("app:guild.memberControls.kick")}</Button>
	</ButtonRow>;
}
