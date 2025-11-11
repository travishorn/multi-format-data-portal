import { stringify } from "csv-stringify/sync";
import { FormatConverter } from "./base.js";

export class CSVConverter extends FormatConverter {
  getMimeType() {
    return "text/csv";
  }

  getExtension() {
    return "csv";
  }

  getAlternativeMimeTypes() {
    return ["application/csv", "text/comma-separated-values"];
  }

  getName() {
    return "CSV";
  }

  /**
   * @param {Array<Record<string, any>>} data
   */
  async convert(data) {
    if (!Array.isArray(data) || data.length === 0) {
      // Return just headers if no data
      return Buffer.from("");
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);

    // Convert data array to CSV format
    const csv = stringify(data, {
      header: true,
      columns: headers,
      cast: {
        // Convert null/undefined to empty string
        date: (/** @type {any} */ value) => value || "",
        number: (/** @type {any} */ value) =>
          value === null || value === undefined ? "" : String(value),
        boolean: (/** @type {any} */ value) =>
          value === null || value === undefined ? "" : String(value),
        object: (/** @type {any} */ value) =>
          value === null || value === undefined ? "" : String(value),
        string: (/** @type {any} */ value) =>
          value === null || value === undefined ? "" : String(value),
      },
    });

    return Buffer.from(csv, "utf-8");
  }
}
