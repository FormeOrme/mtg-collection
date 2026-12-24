import assert from "node:assert/strict";
import test from "node:test";
import {getOracleTagsByOracleId, mapCardDetails} from "./scryfall-card-details.js";

test("maps oracle tag slugs to each tagging's oracle_id", () => {
    const tagsByOracleId = getOracleTagsByOracleId([
        {id: "tag-2", slug: "draw-cards", taggings: [{oracle_id: "card-1"}]},
        {id: "tag-1", slug: "creature", taggings: [{oracle_id: "card-1"}, {oracle_id: "card-2"}]},
    ]);

    assert.deepEqual(tagsByOracleId.get("card-1"), ["creature", "draw-cards"]);
    assert.deepEqual(tagsByOracleId.get("card-2"), ["creature"]);
});

test("excludes oracle tags by ID while retaining slugs for included tags", () => {
    const tagsByOracleId = getOracleTagsByOracleId([
        {id: "excluded-id", slug: "meme", taggings: [{oracle_id: "card-1"}]},
        {id: "included-id", slug: "creature", taggings: [{oracle_id: "card-1"}]},
    ], new Set(["excluded-id"]));

    assert.deepEqual(tagsByOracleId.get("card-1"), ["creature"]);
});

test("excludes descendants of blacklisted tag categories", () => {
    const tagsByOracleId = getOracleTagsByOracleId([
        {id: "draft-root", slug: "draft-signpost", child_ids: ["draft-child"], taggings: []},
        {id: "draft-child", slug: "draft-example", child_ids: ["nested-child"], taggings: []},
        {id: "nested-child", slug: "set-draft-example", taggings: [{oracle_id: "card-1"}]},
        {id: "included-id", slug: "creature", taggings: [{oracle_id: "card-1"}]},
    ], new Set(["draft-root"]));

    assert.deepEqual(tagsByOracleId.get("card-1"), ["creature"]);
});

test("excludes cycle tags even when they are outside the cycle hierarchy", () => {
    const tagsByOracleId = getOracleTagsByOracleId([
        {id: "orphan-cycle-id", slug: "cycle-unlisted", taggings: [{oracle_id: "card-1"}]},
        {id: "included-id", slug: "creature", taggings: [{oracle_id: "card-1"}]},
    ]);

    assert.deepEqual(tagsByOracleId.get("card-1"), ["creature"]);
});

test("omits otag when a card has no oracle tags", () => {
    const details = mapCardDetails({name: "Example", oracle_id: "card-1"}, new Set());

    assert.equal(Object.hasOwn(details, "otag"), false);
});

test("adds matching oracle tags to card details", () => {
    const tagsByOracleId = getOracleTagsByOracleId([
        {id: "tag-1", slug: "draw-cards", taggings: [{oracle_id: "card-1"}]},
    ]);
    const details = mapCardDetails(
        {name: "Example", oracle_id: "card-1"},
        new Set(),
        tagsByOracleId,
    );

    assert.deepEqual(details.otag, ["draw-cards"]);
});