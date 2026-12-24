import axios from "axios";
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import { DATA_PATHS, ensureDataDir } from "../lib/io.js";

const SCRYFALL_BULK_URL = "https://api.scryfall.com/bulk-data";
const FILTER_CONFIG_FILENAME = "scryfall_filter.json";
const REQUIRED_BULK_TYPES = ["oracle_cards", "default_cards", "oracle_tags"];
const DOWNLOAD_URI_FIELD = "jsonl_download_uri";

function loadFilterSchema() {
    const configPath = path.join(DATA_PATHS.CONFIG, FILTER_CONFIG_FILENAME);
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (!config || typeof config.fields !== "object") {
        throw new Error(`Invalid filter config in ${configPath}: expected a 'fields' object`);
    }
    return config.fields;
}

async function fetchRequiredBulkEntries() {
    const response = await axios.get(SCRYFALL_BULK_URL, {
        headers: { Accept: "application/json" },
    });
    const payload = response.data;

    if (payload?.object !== "list" || !Array.isArray(payload?.data)) {
        throw new Error("Unexpected bulk-data payload shape from Scryfall.");
    }

    const byType = new Map(payload.data.map((entry) => [entry.type, entry]));
    const missingTypes = REQUIRED_BULK_TYPES.filter(
        (type) => !byType.get(type)?.[DOWNLOAD_URI_FIELD],
    );
    if (missingTypes.length > 0) {
        throw new Error(
            `Missing bulk entries with ${DOWNLOAD_URI_FIELD} for: ${missingTypes.join(", ")}`,
        );
    }

    return REQUIRED_BULK_TYPES.map((type) => byType.get(type));
}

function filterBySchema(value, schema) {
    if (schema === true) {
        return value;
    }

    if (!schema || typeof schema !== "object") {
        return undefined;
    }

    if (Array.isArray(value)) {
        if (schema === true) {
            return value;
        }
        if (value.length === 0) {
            return [];
        }

        if (typeof value[0] === "object" && value[0] !== null) {
            return value
                .map((item) => filterBySchema(item, schema))
                .filter((item) => item !== undefined && item !== null);
        }

        return value;
    }

    if (value === null || typeof value !== "object") {
        return undefined;
    }

    const output = {};
    for (const [key, childSchema] of Object.entries(schema)) {
        if (!(key in value)) {
            continue;
        }
        const filtered = filterBySchema(value[key], childSchema);
        if (filtered !== undefined) {
            output[key] = filtered;
        }
    }
    return output;
}

async function streamAndFilterBulkJson(inputStream, outputStream, schema) {
    const lineReader = readline.createInterface({ input: inputStream, crlfDelay: Infinity });

    let processedRecords = 0;
    let writtenRecords = 0;

    outputStream.write("[\n");

    for await (const line of lineReader) {
        if (!line.trim()) {
            continue;
        }

        processedRecords += 1;
        const parsedCard = JSON.parse(line);
        const filteredCard = filterBySchema(parsedCard, schema);

        if (filteredCard && Object.keys(filteredCard).length > 0) {
            if (writtenRecords > 0) {
                outputStream.write(",\n");
            }
            outputStream.write(JSON.stringify(filteredCard));
            writtenRecords += 1;
        }
    }

    await new Promise((resolve, reject) => {
        outputStream.on("error", reject);
        outputStream.end("\n]\n", resolve);
    });

    return { processedRecords, writtenRecords };
}

async function downloadAndFilterBulk(entry, schema) {
    // Bulk source is gzipped JSONL; downstream loaders expect a plain <type>.json array file.
    // The filename is intentionally undated (e.g. default-cards.json) so there is one
    // stable snapshot per bulk type; the bulk `updated_at` is logged above.
    const destinationName = `${entry.type.replaceAll("_", "-")}.json`;
    const destinationPath = path.join(DATA_PATHS.SOURCES, destinationName);
    const temporaryDestinationPath = `${destinationPath}.tmp`;

    console.log(`Downloading ${entry.type} (${entry.updated_at}) -> ${destinationName}`);

    const response = await axios.get(entry[DOWNLOAD_URI_FIELD], {
        responseType: "stream",
        maxBodyLength: Infinity,
        timeout: 0,
    });

    const outputStream = fs.createWriteStream(temporaryDestinationPath);
    const gunzipStream = response.data.pipe(zlib.createGunzip());
    let processedRecords = 0;
    let writtenRecords = 0;

    try {
        const entrySchema = entry.type === "oracle_tags" ? true : schema;
        const result = await streamAndFilterBulkJson(gunzipStream, outputStream, entrySchema);
        processedRecords = result.processedRecords;
        writtenRecords = result.writtenRecords;
        fs.renameSync(temporaryDestinationPath, destinationPath);
    } catch (error) {
        outputStream.destroy();
        gunzipStream.destroy();
        if (fs.existsSync(temporaryDestinationPath)) {
            fs.unlinkSync(temporaryDestinationPath);
        }
        throw error;
    }

    console.log(
        `Finished ${entry.type}: processed ${processedRecords} records, wrote ${writtenRecords} records to ${destinationPath}`,
    );
}

async function main() {
    ensureDataDir();

    const schema = loadFilterSchema();
    const entries = await fetchRequiredBulkEntries();

    for (const entry of entries) {
        await downloadAndFilterBulk(entry, schema);
    }

    console.log("Bulk download and filtering completed.");
}

try {
    await main();
} catch (error) {
    console.error(`Bulk download workflow failed: ${error.message}`);
    process.exitCode = 1;
}