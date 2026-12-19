/**
 * Style checks of the texts of a rewritten event
 */
import {
	entriesOf, keysOf
} from "./common.mjs";
import {
	byCodePoint, difference, get, need, pyRepr, truthy
} from "./python.mjs";

const TEXT_LENGTHS = {
	intro: [180, 420],
	choice: [8, 90],
	// Bounds of what is reasonable, not a target: an outcome is as long as what it tells (SKILL.md)
	outcome: [60, 420]
};

// Python's Unicode \w and \s, so that the checks behave like the original Python validator
const WORD = "[\\p{L}\\p{N}_]";
const SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const PLACEHOLDER = /\{\{[^}]+\}\}|\{emote:[^}]+\}|\$t\([^)]+\)/gu;
const DIRECT_SPEECH_VERB = new RegExp(
	`(?<!${WORD})(?:dit-il|dit-elle|s'exclame-t-il|s'exclame-t-elle|s'écrie-t-il|répond-il|répond-elle|lance-t-il|lance-t-elle|ajoute-t-il|ajoute-t-elle)(?!${WORD})`,
	"u"
);
const NAMED_CONDITION = new RegExp(
	`(?<!${WORD})(?:Votre|Vos) (?:agilité|réputation|aura|force|vitesse|niveau|karma|expérience)(?!${WORD})`,
	"u"
);
const MISSING_SPACE = new RegExp(`[^${SPACE}][!?;:]`, "u");
const TRAILING_SPACES = new RegExp(`[${SPACE}]+$`, "u");
const BLANK = new RegExp(`^[${SPACE}]*$`, "u");
const CHOICE_SHORT_LENGTH = 40;

// A word repeated this many times in one outcome reads heavy: a pronoun or a synonym replaces one
const REPEATED_WORD_COUNT = 3;
const REPEATED_WORD_MIN_LENGTH = 5;
const COMMON_WORDS = new Set([
	"vous", "votre", "dans", "pour", "avec", "sans", "mais", "puis", "quand", "comme", "toute", "toutes", "leurs", "elles", "encore", "avant", "après",
	"alors", "celui", "celle", "autre", "autres", "faire", "entre", "chaque", "moment", "enfin", "aussi", "jusqu", "jamais", "pendant", "depuis",
	"quelques", "cette", "notre", "ainsi", "assez", "était", "contre", "dessus", "dessous", "devant", "derrière", "autour", "toujours", "plusieurs"
]);

/**
 * The words of an outcome that come back at least REPEATED_WORD_COUNT times (plural folded, names and short words ignored)
 * @param {string} text
 * @returns {string[]}
 */
function repeatedWords(text) {
	const counts = new Map();
	for (const word of text.replace(PLACEHOLDER, "").match(/\p{L}+/gu) ?? []) {
		const lower = word.toLowerCase();
		if ([...word].length >= REPEATED_WORD_MIN_LENGTH && word[0] === lower[0] && !COMMON_WORDS.has(lower)) {
			const singular = lower.replace(/[sx]$/u, "");
			counts.set(singular, (counts.get(singular) ?? 0) + 1);
		}
	}
	return [...counts].filter(([, count]) => count >= REPEATED_WORD_COUNT).map(([word]) => word);
}

/**
 * Collected problems of an event: errors block the rewrite, warnings are advice
 * @typedef {{errors: string[], warnings: string[]}} Report
 */

/**
 * Style rules of a text: each one reports an error or a warning when its test matches
 * @type {{level: "errors" | "warnings", test: (text: string, kind: string) => boolean, message: string | ((text: string) => string)}[]}
 */
const TEXT_RULES = [
	{
		level: "errors", test: text => /[«»"“”]/u.test(text), message: "quotes (no direct speech)"
	},
	{
		level: "errors", test: text => DIRECT_SPEECH_VERB.test(text), message: "direct speech verb"
	},
	{
		level: "errors", test: text => text.includes("’"), message: "curly apostrophe"
	},
	{
		level: "errors", test: text => text.includes("—"), message: "em dash (an incise goes between en dashes – like this –)"
	},
	{
		level: "warnings",
		test: text => [...text.matchAll(/(?<!\p{L})avant qu(?:e |')([^,.;:!?]*)/giu)].some(clause => !/(?:^|\s)(?:ne\s|n')/u.test(` ${clause[1]}`)),
		message: "\"avant que\" without the expletive ne: the reviewers prefer it (avant que le fermier ne se retourne)"
	},
	{
		level: "warnings",
		test: text => /vous (?:prévien|cri|di|annonc|lanc|rappell)\p{L}* qu.on (?:l.a|lui a|les a|leur a) (?:averti|signalé|prévenu|parlé)/u.test(text),
		message: "a character announces what he was told about the player (vous crie qu'on l'a averti de vos larcins): the narrator says it in passing and the character acts (averti de vos larcins, il vous crie de vous éloigner)"
	},
	{
		level: "warnings",
		test: text => /(?<!\p{L})(?:le|les|au|aux|du|des|deux|trois|quelques) compagnons?(?!\p{L})(?! d[e'])/iu.test(text),
		message: "\"le compagnon\" alone: a companion belongs to someone (ses compagnons, l'un de ses compagnons); write l'homme, la femme or the name of the group (les Annonciateurs)"
	},
	{
		level: "warnings",
		test: (text, kind) => kind === "outcome" && repeatedWords(text).length > 0,
		message: text => `${repeatedWords(text).join(", ")} ${REPEATED_WORD_COUNT} times in the outcome: a pronoun or a synonym replaces one (des pancartes → des écriteaux)`
	},
	{
		level: "warnings", test: text => MISSING_SPACE.test(text.replace(/\{[^}]*\}|\$t\([^)]*\)/gu, "")), message: "missing space before ! ? ; :"
	},
	{
		level: "warnings", test: text => text.split("!").length - 1 > 1, message: "more than one !"
	},
	{
		level: "warnings", test: text => NAMED_CONDITION.test(text), message: "names the condition instead of showing it"
	},
	{
		level: "errors", test: (text, kind) => kind === "intro" && /(?:\.\.\.|…)$/u.test(text.replace(TRAILING_SPACES, "")), message: "intro ends with ellipsis"
	},
	{
		level: "warnings", test: (text, kind) => kind === "choice" && /^(?:Essayer|Tenter) d/u.test(text), message: "the choice aims at success, not an attempt (Faire fuir, not Essayer de faire fuir)"
	},
	{
		level: "warnings", test: (text, kind) => kind === "choice" && !/[.!?]$/u.test(text.replace(TRAILING_SPACES, "")), message: "the choice ends without a period"
	},
	{
		level: "warnings", test: (text, kind) => kind === "choice" && /quand même/u.test(text), message: "the choice judges itself (quand même): say the action only"
	},
	{
		level: "warnings", test: (text, kind) => kind === "choice" && [...text].length > CHOICE_SHORT_LENGTH, message: `choice longer than ${CHOICE_SHORT_LENGTH} chars: keep the details for the outcome`
	},
	{
		level: "warnings", test: text => /(?<!\p{L})retard(?!\p{L})|plus tard que prévu/u.test(text), message: "\"retard\" or \"plus tard que prévu\": the player has no schedule (write \"plus longtemps que prévu\")"
	},
	{
		level: "warnings",
		test: text => /souffl\p{L}* (?:sur|dans) (?:votre|vos|sa|ses) (?:main|paume|doigt)/u.test(text) && !/brûl|braise|feu|froid|gel|glac|engourd/u.test(text),
		message: "blowing on the hands only cools a burn or warms cold fingers: show a gesture that suits the injury, and that the hands are free to make"
	},
	{
		level: "warnings", test: text => /(?<!\p{L})(?:désormais|plus jamais|à jamais|pour toujours)(?!\p{L})/iu.test(text), message: "\"désormais\", \"plus jamais\": the world stays in a permanent present, an outcome leaves no lasting change"
	},
	{
		level: "warnings", test: text => /encore et encore|de plus en plus fort/u.test(text), message: "escalation (encore et encore, de plus en plus fort): the player reacts at once"
	},
	{
		level: "warnings", test: text => text.split(/[.!?]/u).some(sentence => (sentence.match(/(?<!\p{L})puis(?!\p{L})/gu) ?? []).length >= 3), message: "three puis in one sentence: two at most"
	},
	{
		level: "warnings",
		test: text => /entendu parler de vous(?:,? et (?:pas )?en bien)?\s*(?:[.!]|$)|(?:dit|parlé|dire) (?:du bien|du mal|en bien|en mal) de vous/u.test(text),
		message: "\"entendu parler de vous\" alone is vague: say what was heard (votre hargne, vos dons à l'Oracle)"
	},
	{
		level: "warnings",
		test: text => /(?<!\p{L})(?:une|deux|trois|quatre|cinq|six|dix|\d+) (?:heure|minute)s?(?!\p{L})/u.test(text),
		message: "precise duration (une heure plus tard, au bout de 30 minutes): it announces a time alteration the outcome does not show; the game displays the time lost, write un moment, plus longtemps que prévu or des heures"
	},
	{
		level: "warnings",
		test: text => /nains? du (?:Mont )?C[ée]lestrum/u.test(text),
		message: "\"nain du Célestrum\" is not a name the owner accepts: name the character, or describe him (un vieux nain à la barbe tressée)"
	},
	{
		level: "warnings",
		test: text => /(?<!\p{L})(?:pont|arche|passerelle|poutre|tronc)s?(?!\p{L})[^.!?]{0,30}(?<!\p{L})enjamb(?!ée)/u.test(text),
		message: "a bridge or an arch has no legs, it does not enjamber: it links the two sides (relie les deux bords)"
	},
	{
		level: "warnings",
		test: text => /main de la princesse|(?:quête|course|concours) (?:de|pour) la princesse|princesse[^.!?]{0,60}(?:refus|épous|attend (?:son|un) champion)|épous\w* la princesse|(?:cœur|coeur) de (?:la|votre)(?: chère)? princesse|marier sa fille/iu.test(text),
		message: "the prize of the Concours is the Crown, not the princess's hand: no quest of the princess, no hand to win, no champion she refuses or marries (she may appear, never as a trophy)"
	},
	{
		level: "warnings",
		test: text => /chutes? (?:des|d'une|de l') ?[îi]les?(?!\p{L})|(?:tomb|chu)(?:é|ée|és|ées|ent|e) (?:des|d'une) [îi]les?(?!\p{L})|(?<!\p{L})[îi]les? (?:qui )?(?:tomb|dériv|bouge|flott|affleur|revien|repart|se rapproch|s'approch|s'écras|arrive)|(?<!\p{L})[îi]les? errantes?/iu.test(text),
		message: "the islands never move: they stay far at sea behind the fog (Îles Brisées); what comes back each week is the Colosse of one of them, who half-wakes, and the Annonciateurs predict that a Colosse will wake for good (not an island that drifts, comes closer, falls or crashes)"
	}
];

function checkPlaceholders(report, path, text, ref) {
	for (const placeholder of new Set((ref || "").match(PLACEHOLDER) ?? [])) {
		if (!text.includes(placeholder)) {
			report.errors.push(`${path}: placeholder ${placeholder} missing`);
		}
	}
}

function checkLength(report, path, text, kind) {
	const [low, high] = TEXT_LENGTHS[kind];
	const length = [...text].length;
	if (length < low || length > high) {
		report.warnings.push(`${path}: ${length} chars (reasonable ${low}-${high})`);
	}
}

/**
 * Check the style and the length of a text, and that it keeps the placeholders of the original one
 * @param {Report} report
 * @param {string} path
 * @param {unknown} text
 * @param {{ref?: string, kind?: "intro" | "choice" | "outcome"}} reference original text and kind of text
 */
function checkText(report, path, text, { ref = "", kind = "outcome" } = {}) {
	if (typeof text !== "string" || BLANK.test(text)) {
		report.errors.push(`${path}: empty text`);
		return;
	}
	checkPlaceholders(report, path, text, ref);
	for (const rule of TEXT_RULES.filter(textRule => textRule.test(text, kind))) {
		report[rule.level].push(`${path}: ${typeof rule.message === "function" ? rule.message(text) : rule.message}`);
	}
	checkLength(report, path, text, kind);
}

function checkPossibilityTexts(report, name, possibility, original) {
	if (name !== "end") {
		checkText(report, `${name}.text`, get(possibility, "text"), {
			ref: get(original, "text", ""), kind: "choice"
		});
	}
	else if (truthy(get(possibility, "text"))) {
		report.errors.push("end.text: the end possibility has no choice label");
	}
	for (const [outcome, text] of entriesOf(get(possibility, "outcomes", {}))) {
		checkText(report, `${name}.outcomes.${outcome}`, text, { ref: get(get(original, "outcomes", {}), outcome, "") });
	}
	for (const [outcome, texts] of entriesOf(get(possibility, "fights", {}))) {
		for (const [side, text] of entriesOf(texts)) {
			checkText(report, `${name}.fights.${outcome}.${side}`, text);
		}
	}
	for (const [outcome, text] of entriesOf(get(possibility, "timeGains", {}))) {
		checkText(report, `${name}.timeGains.${outcome}`, text);
	}
}

/**
 * Check the texts: intro, choice labels and outcomes, against the original ones
 * @param {Report} report
 * @param {any} out writer output
 * @param {any} orig original event
 */
export function checkTexts(report, out, orig) {
	const origPossibilities = need(orig, "possibilities");
	checkText(report, "text", get(out, "text"), {
		ref: need(orig, "text"), kind: "intro"
	});
	for (const [variant, text] of entriesOf(get(out, "introVariants", {}))) {
		checkText(report, `introVariants.${variant}`, text, {
			ref: need(orig, "text"), kind: "intro"
		});
	}
	const tp = get(out, "possibilities", {});
	const missing = difference(keysOf(origPossibilities), keysOf(tp));
	if (missing.size > 0) {
		report.errors.push(`original possibilities removed: ${pyRepr([...missing].sort(byCodePoint))}`);
	}
	// A new event has no original: all its possibilities are new
	if (keysOf(origPossibilities).length > 0 && difference(keysOf(tp), keysOf(origPossibilities)).size > 2) {
		report.warnings.push("more than 2 new possibilities");
	}
	for (const [name, possibility] of entriesOf(tp)) {
		checkPossibilityTexts(report, name, possibility, get(origPossibilities, name, {}));
	}
}

