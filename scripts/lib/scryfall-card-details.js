import {slugify} from "./utils.js";

const CARD_DETAIL_FIELDS = [
    ["name", "name"],
    ["mana_cost", "mana_cost"],
    ["cmc", "mana_value"],
    ["colors", "colors"],
    ["color_identity", "color_identity"],
    ["type_line", "type"],
    ["oracle_text", "oracle"],
    ["keywords", "keywords"],
    ["loyalty", "loyalty"],
    ["defense", "defense"],
];

const CARD_FACE_DETAIL_FIELDS = CARD_DETAIL_FIELDS.filter(([field]) => field !== "cmc" && field !== "color_identity");

export function getSharedKeywords(cards) {
    const keywordCounts = new Map();
    for (const card of cards) {
        const cardKeywords = new Set([
            ...(card.keywords ?? []),
            ...(card.card_faces ?? []).flatMap((face) => face.keywords ?? []),
        ]);
        for (const keyword of cardKeywords) {
            keywordCounts.set(keyword, (keywordCounts.get(keyword) ?? 0) + 1);
        }
    }
    return new Set([...keywordCounts]
        .filter(([, count]) => count > 1)
        .map(([keyword]) => keyword));
}

function pickFields(card, fields, sharedKeywords) {
    const details = Object.fromEntries(fields
        .filter(([source]) => card[source] !== undefined
            && card[source] !== null
            && !(source === "mana_cost" && card[source] === ""))
        .map(([source, target]) => [
            target,
            source === "keywords"
                ? card[source].filter((keyword) => sharedKeywords.has(keyword))
                : card[source],
        ]));

    if (card.power !== undefined && card.power !== null && card.toughness !== undefined && card.toughness !== null) {
        details.pt = `${card.power}/${card.toughness}`;
    }

    return details;
}

function omitEmptyContainers(value) {
    if (Array.isArray(value)) {
        const values = value.map(omitEmptyContainers).filter((item) => item !== undefined);
        return values.length === 0 ? undefined : values;
    }
    if (value !== null && typeof value === "object") {
        const entries = Object.entries(value)
            .map(([key, item]) => [key, omitEmptyContainers(item)])
            .filter(([, item]) => item !== undefined);
        return entries.length === 0 ? undefined : Object.fromEntries(entries);
    }
    return value;
}

export function mapCardDetails(card, sharedKeywords) {
    return omitEmptyContainers({
        slug: slugify(card.name),
        ...pickFields(card, CARD_DETAIL_FIELDS, sharedKeywords),
        ...(Array.isArray(card.card_faces) ? {
            card_faces: card.card_faces.map((face) => pickFields(face, CARD_FACE_DETAIL_FIELDS, sharedKeywords))
        } : {}),
    });
}