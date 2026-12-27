import { parse } from "@twemoji/parser";
import { ReactNode } from "react";
import {
	PixelRatio, Platform, StyleProp, StyleSheet, Text, TextProps, TextStyle, View, ViewStyle
} from "react-native";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	spokenStruck, struckParts
} from "@/src/display/Struck";

type EmojiEntity = ReturnType<typeof parse>[number];

/** Game texts come back screen after screen: past this many, the oldest parse is forgotten. */
const PARSED_TEXTS_KEPT = 500;
const parsedTexts = new Map<string, readonly EmojiEntity[]>();

const EMOJI_PRESENTATION = "\uFE0F";

/** The last character of a text, when it is a drawing. */
const TRAILING_PICTOGRAPH = /\p{Extended_Pictographic}$/u;

/**
 * The parser misses the hand, the detective, the skier and the weightlifter without a skin tone: it only finds
 * the mark that follows them, which would leave the drawing to the phone's own font.
 */
function completeEntity(text: string, entity: EmojiEntity): EmojiEntity {
	const [start, end] = entity.indices;
	const missed = entity.text === EMOJI_PRESENTATION ? TRAILING_PICTOGRAPH.exec(text.slice(0, start))?.[0] : undefined;
	return missed
		? {
			...entity, text: `${missed}${entity.text}`, indices: [start - missed.length, end]
		}
		: entity;
}

/** Where the emojis of a text sit; the regex scan is kept since the same texts are drawn again and again. */
export function emojiEntities(text: string): readonly EmojiEntity[] {
	const known = parsedTexts.get(text);
	if (known) {
		return known;
	}
	const entities = parse(text).map(entity => completeEntity(text, entity));
	const oldest = parsedTexts.keys().next();
	if (parsedTexts.size >= PARSED_TEXTS_KEPT && !oldest.done) {
		parsedTexts.delete(oldest.value);
	}
	parsedTexts.set(text, entities);
	return entities;
}

/** Inter's capitals rise this share of the font size above the baseline. */
const CAP_HEIGHT_RATIO = 0.727;

/** Inter's ascender to descender, as a share of the font size: the height of a line whose style sets none. */
const NATURAL_LINE_HEIGHT_RATIO = 1.21;

/** React Native's own text size, for a text whose style sets none. */
const DEFAULT_FONT_SIZE = 14;

/** How the emojis of a text are drawn: their size, and how far they are lowered onto the words. */
export type InlineEmoji = {
	size: number; offset: number;
};

/**
 * iOS centres the words in a line taller than they need, but leaves the images at the bottom of it: how far those
 * must be raised to follow the words.
 */
function wordsRise(fontSize: number, lineHeight: number | undefined): number {
	return Platform.OS === "ios" && lineHeight ? Math.max(0, lineHeight - fontSize * NATURAL_LINE_HEIGHT_RATIO) / 2 : 0;
}

/**
 * Both platforms stand an inline image on the baseline of its line, so an emoji as tall as the letters rises
 * above them, and iOS cuts what passes the box of the text. Lowered by `offset`, it is centred on the capitals
 * whatever the size of the text and of the emoji; and since Inter's capitals sit in the middle of its line, an
 * emoji no taller than the line always stays whole. It is as tall as the letters unless a size is asked.
 *
 * The phone's own text size enlarges the letters and their lines, never the images: they are enlarged with them here.
 */
export function inlineEmoji(textStyle: StyleProp<TextStyle>, emojiSize?: number): InlineEmoji {
	const flat = StyleSheet.flatten(textStyle);
	const fontSize = flat?.fontSize ?? DEFAULT_FONT_SIZE;
	const size = Math.min(emojiSize ?? fontSize, flat?.lineHeight ?? fontSize * NATURAL_LINE_HEIGHT_RATIO);
	const offset = (size - fontSize * CAP_HEIGHT_RATIO) / 2 - wordsRise(fontSize, flat?.lineHeight);
	const scale = PixelRatio.getFontScale();
	return {
		size: size * scale, offset: offset * scale
	};
}

/** Draws nothing: iOS takes the line height of a paragraph from its first character, and an image has none. */
const LINE_START = "\u200B";

/** What a line opening with an emoji needs before it, to be as tall as the others. */
export function lineStart(line: string): string {
	return Platform.OS === "ios" && emojiEntities(line)[0]?.indices[0] === 0 ? LINE_START : "";
}

/**
 * The text split into words and emojis, ready to be laid out on a wrapping line.
 *
 * Exposed so prose that also carries emphasis can style each piece without re-implementing the
 * emoji substitution.
 */
export function twemojiParts({
	text, textStyle, emoji, keyPrefix = ""
}: {
	text: string;
	textStyle?: StyleProp<TextStyle>;

	/** From `inlineEmoji`, with the style of the text holding the pieces. */
	emoji: InlineEmoji;
	keyPrefix?: string;
}): ReactNode[] {
	const entities = emojiEntities(text);

	const parts: ReactNode[] = [];
	let lastIndex = 0;

	entities.forEach(entity => {
		const [startIndex, endIndex] = entity.indices;
		if (startIndex > lastIndex) {
			parts.push(
				<Text key={`${keyPrefix}text-${lastIndex}-${startIndex}`} style={textStyle}>
					{text.slice(lastIndex, startIndex)}
				</Text>
			);
		}
		parts.push(
			<TwemojiIcon
				key={`${keyPrefix}emoji-${startIndex}-${endIndex}`}
				emoji={entity.text}
				size={emoji.size}
				verticalOffset={emoji.offset}
			/>
		);
		lastIndex = endIndex;
	});

	if (lastIndex < text.length) {
		parts.push(
			<Text key={`${keyPrefix}text-last`} style={textStyle}>
				{text.slice(lastIndex)}
			</Text>
		);
	}

	return parts;
}

/** Game texts open with their emoji: split it off so it can take an icon slot and the rest a title style. */
export function splitLeadingEmoji(label: string): {
	emoji?: string; text: string;
} {
	const trimmed = label.trimStart();
	const [first] = emojiEntities(trimmed);
	if (first?.indices[0] !== 0) {
		return { text: trimmed };
	}
	return {
		emoji: first.text, text: trimmed.slice(first.indices[1]).trimStart()
	};
}

/** A drawn emoji is a picture without a name: a screen reader would keep the unit of a price to itself. The text is told with its emojis. */
export function spokenEmojis(text: string): Pick<TextProps, "accessibilityLabel"> {
	const spoken = spokenStruck(text);
	return spoken !== text || emojiEntities(text).length > 0 ? { accessibilityLabel: spoken } : {};
}

const STRUCK_STYLE = { textDecorationLine: "line-through" } as const;

/** A figure the player's level holds back is struck out within the line, as Discord writes it. */
function struckTwemojiParts(text: string, emoji: InlineEmoji): ReactNode[] {
	return struckParts(text).flatMap((part, order) => twemojiParts({
		text: part.text, emoji, keyPrefix: `${order}-`, ...part.struck ? { textStyle: STRUCK_STYLE } : {}
	}));
}

/** Laid out as one paragraph, so a long label wraps its words after the emoji instead of pushing the text below it. */
export function TwemojiText({
	children, textStyle, containerStyle, emojiSize, ...text
}: Pick<TextProps, "numberOfLines" | "adjustsFontSizeToFit" | "minimumFontScale" | "maxFontSizeMultiplier" | "accessibilityRole"> & {
	children: string;
	textStyle?: StyleProp<TextStyle>;
	containerStyle?: StyleProp<ViewStyle>;

	/** Only for an emoji meant to stand apart from the letters: by default it is as tall as they are. */
	emojiSize?: number;
}): ReactNode {
	const parts = struckTwemojiParts(children, inlineEmoji(textStyle, emojiSize));
	return <View style={containerStyle}><Text style={textStyle} {...spokenEmojis(children)} {...text}>{lineStart(children)}{parts}</Text></View>;
}
