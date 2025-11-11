import { parse } from "csv-parse/sync";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Cache for parsed CSV data
const dataCache = new Map();

/**
 * Parses numeric values from strings, handling commas and empty values
 * @param {string | number | null | undefined} value
 * @returns {number | string | null}
 */
function parseNumeric(value) {
  if (!value) {
    return null;
  }
  const strValue = typeof value === "string" ? value : String(value);
  if (strValue.trim() === "") {
    return null;
  }
  // Remove commas and parse as float
  const cleaned = strValue.replace(/,/g, "");
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? strValue : parsed;
}

/**
 * Loads and parses a CSV file, caching the result
 * @param {string} filePath - Path to the CSV file
 * @returns {Promise<Array<Object>>} Parsed data as array of objects
 */
export async function loadCSVData(filePath) {
  // Check cache first
  if (dataCache.has(filePath)) {
    return dataCache.get(filePath);
  }

  try {
    // Resolve path relative to project root
    const absolutePath = join(__dirname, "..", filePath);
    const csvContent = readFileSync(absolutePath, "utf-8");

    // Parse CSV with headers
    const records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      cast: (/** @type {string} */ value, /** @type {any} */ context) => {
        // Convert numeric columns
        const numericColumns = [
          "Latitude",
          "Longitude",
          "IC School ID",
          "DESE Code",
        ];
        const columnName = String(context.column || "");
        if (numericColumns.includes(columnName)) {
          return parseNumeric(value);
        }
        // Handle Area (sq ft) - has commas
        if (columnName === "Area (sq ft)") {
          return parseNumeric(value);
        }
        return value;
      },
    });

    // Cache the parsed data
    dataCache.set(filePath, records);
    return records;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to load CSV data from ${filePath}: ${message}`);
  }
}

/**
 * Clears the data cache (useful for testing or reloading data)
 */
export function clearCache() {
  dataCache.clear();
}
