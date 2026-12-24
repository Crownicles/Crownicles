import { splitLeadingEmoji } from "@/src/design/TwemojiText";

/** Below this, a paragraph is left whole; past it, the next end of a sentence starts a new one. */
const PARAGRAPH_LENGTH = 170;

/** A last paragraph shorter than this joins the one before rather than standing alone. */
const SHORTEST_LAST_PARAGRAPH = 70;

/** The end of a sentence, its closing marks with it, up to the capital, emoji or opening mark of the next one. */
const SENTENCE_END = /[.!?…]+["»”)]*\s+(?=[\p{Lu}\p{Extended_Pictographic}«“"¿¡*])/gu;

const OPENING_TITLE = /^\*\*(?<title>[^*]+)\*\*\s*/u;

/** Whether a cut here would leave a quote, an emphasis or a parenthesis open. */
function isClosed(text: string): boolean {
	const count = (mark: string): number => text.split(mark).length - 1;
	return count("**") % 2 === 0
		&& count("*") % 2 === 0
		&& count("\"") % 2 === 0
		&& count("«") === count("»")
		&& count("“") === count("”")
		&& count("(") === count(")");
}

function paragraphsOf(line: string): string[] {
	const paragraphs: string[] = [];
	let start = 0;
	for (const end of line.matchAll(SENTENCE_END)) {
		const cut = end.index + end[0].length;
		if (cut - start >= PARAGRAPH_LENGTH && isClosed(line.slice(start, cut))) {
			paragraphs.push(line.slice(start, cut).trim());
			start = cut;
		}
	}
	const rest = line.slice(start).trim();
	const last = paragraphs.at(-1);
	if (last !== undefined && rest.length < SHORTEST_LAST_PARAGRAPH) {
		return [...paragraphs.slice(0, -1), `${last} ${rest}`.trim()];
	}
	return rest ? [...paragraphs, rest] : paragraphs;
}

export type ReadingText = {
	title?: string; paragraphs: string[];
};

/**
 * A story laid out to be read on a page: the game writes it as one block, shared with Discord, so the
 * paragraphs are cut here, at the end of a sentence. A bold opening becomes the title, with its emoji.
 */
export function readingText(story: string): ReadingText {
	const opening = OPENING_TITLE.exec(story);
	const title = opening?.groups?.title;
	const afterTitle = opening ? story.slice(opening[0].length) : story;
	const {
		emoji, text
	} = title ? splitLeadingEmoji(afterTitle) : { text: story };
	if (!title || !(/[.!?…]\s*$/u).test(title) || !text) {
		return { paragraphs: story.split("\n").flatMap(paragraphsOf) };
	}
	return {
		title: emoji ? `${title.trim()} ${emoji}` : title.trim(), paragraphs: text.split("\n").flatMap(paragraphsOf)
	};
}
