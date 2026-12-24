## CDNs:

### `arena_collection.json`

The user's MTG Arena collection — an array of `[cardId, ownedQuantity]` pairs, sorted by card release date.

https://cdn.jsdelivr.net/gh/FormeOrme/mtg-collection@latest/data/generated/arena_collection.json

### `scryfall_barebone.json`

Extended Scryfall card data in a compact format, including Standard format legality status (0 = not in Standard, 1 = in Standard, 2 = leaving Standard).

https://cdn.jsdelivr.net/gh/FormeOrme/mtg-collection@latest/data/generated/scryfall_barebone.json

### `scryfall_card_details.json`

Scryfall card details keyed by slug, including `oracle` text, mana cost and value, colors, color identity, `type`, keywords, combined `pt`, loyalty and defense, human-readable oracle-tag slugs in `otag` when present, and face-level details for multi-faced cards. Oracle tag exclusions are configured as stable ID-to-slug mappings in `data/config/oracle_tag_blacklist.json`; excluded category tags also exclude their descendants. Cycle tags and tags for Un-set, draft, Planechase, Ante, card-name trivia, and memes are omitted. Empty arrays and objects are omitted.

https://cdn.jsdelivr.net/gh/FormeOrme/mtg-collection@latest/data/generated/scryfall_card_details.json
