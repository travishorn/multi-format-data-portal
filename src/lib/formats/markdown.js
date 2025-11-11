import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class MarkdownConverter extends FormatConverter {
  getMimeType() {
    return "text/markdown";
  }

  getExtension() {
    return "md";
  }

  getAlternativeMimeTypes() {
    return ["text/x-markdown", "text/md"];
  }

  getName() {
    return "Markdown";
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    if (!Array.isArray(data) || data.length === 0) {
      return Buffer.from("", "utf-8");
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);

    // Helper function to convert value to string and escape pipes
    /**
     * @param {any} value
     * @returns {string}
     */
    const formatValue = (value) => {
      if (value === null || value === undefined) {
        return "";
      }
      return String(value).replace(/\|/g, "\\|");
    };

    // Helper function to check if a value is a valid number
    /**
     * @param {any} value
     * @returns {boolean}
     */
    const isNumeric = (value) => {
      if (value === null || value === undefined || value === "") {
        return false; // Empty values don't count as numeric
      }
      // Check if it's already a number type
      if (typeof value === "number") {
        return !isNaN(value) && isFinite(value);
      }
      // Check if string can be parsed as number (handles commas, spaces, etc.)
      const str = String(value).trim();
      if (str === "") return false;
      // Remove commas and spaces, then check if it's a valid number
      const cleaned = str.replace(/,/g, "").replace(/\s/g, "");
      const parsed = parseFloat(cleaned);
      return !isNaN(parsed) && isFinite(parsed) && cleaned === String(parsed);
    };

    // Detect numeric columns (columns where ALL non-empty values are numeric)
    /** @type {Record<string, boolean>} */
    const numericColumns = {};
    headers.forEach((header) => {
      const allValues = data.map(
        (row) => /** @type {Record<string, any>} */ (row)[header],
      );
      const nonEmptyValues = allValues.filter(
        (val) => val !== null && val !== undefined && val !== "",
      );

      // If column has no values, it's not numeric
      if (nonEmptyValues.length === 0) {
        numericColumns[header] = false;
        return;
      }

      // Check if all non-empty values are numeric
      numericColumns[header] = nonEmptyValues.every((val) => isNumeric(val));
    });

    // Calculate maximum width for each column
    /** @type {Record<string, number>} */
    const columnWidths = {};
    headers.forEach((header) => {
      // Start with header width
      columnWidths[header] = header.length;

      // Check all data rows for this column
      data.forEach((row) => {
        const value = formatValue(
          /** @type {Record<string, any>} */ (row)[header],
        );
        if (value.length > columnWidths[header]) {
          columnWidths[header] = value.length;
        }
      });
    });

    // Padding helper functions
    /**
     * @param {string} str
     * @param {number} width
     * @returns {string}
     */
    const padLeft = (str, width) => {
      return str.padStart(width);
    };

    /**
     * @param {string} str
     * @param {number} width
     * @returns {string}
     */
    const padRight = (str, width) => {
      return str.padEnd(width);
    };

    /**
     * @param {string} str
     * @param {number} width
     * @returns {string}
     */
    const padCenter = (str, width) => {
      const padding = width - str.length;
      const leftPad = Math.floor(padding / 2);
      const rightPad = padding - leftPad;
      return " ".repeat(leftPad) + str + " ".repeat(rightPad);
    };

    // Alignment configuration
    // Auto-detect numeric columns and right-align them
    // User-provided alignment options take precedence
    /** @type {string | Record<string, string>} */
    let alignment = options.alignment || "left";

    // If no explicit alignment object provided, create one based on numeric detection
    /** @type {Record<string, string>} */
    let alignmentObj;
    if (typeof alignment !== "object") {
      alignmentObj = {};
      headers.forEach((header) => {
        alignmentObj[header] = numericColumns[header] ? "right" : "left";
      });
    } else {
      alignmentObj = alignment;
      // Merge user alignment with auto-detected numeric columns
      // User alignment takes precedence, but fill in missing ones with auto-detection
      headers.forEach((header) => {
        if (!(header in alignmentObj)) {
          alignmentObj[header] = numericColumns[header] ? "right" : "left";
        }
      });
    }

    // Build markdown table
    let markdown = "";

    // Header row with padding (align headers based on their column type)
    const headerCells = headers.map((header) => {
      const headerAlign = alignmentObj[header] || "left";
      if (headerAlign === "right") {
        return padLeft(formatValue(header), columnWidths[header]);
      } else if (headerAlign === "center") {
        return padCenter(formatValue(header), columnWidths[header]);
      } else {
        return padRight(formatValue(header), columnWidths[header]);
      }
    });
    markdown += "| " + headerCells.join(" | ") + " |\n";

    // Separator row with hyphens (padded to match column widths)
    let separatorRow = "|";
    headers.forEach((header) => {
      const width = columnWidths[header];
      let alignPattern = "";

      // Per-column alignment specified
      const colAlign = alignmentObj[header] || "left";
      if (colAlign === "center") {
        alignPattern = ":" + "-".repeat(Math.max(2, width - 2)) + ":";
      } else if (colAlign === "right") {
        alignPattern = "-".repeat(Math.max(2, width - 1)) + ":";
      } else {
        alignPattern = ":" + "-".repeat(Math.max(2, width - 1));
      }

      separatorRow += " " + alignPattern + " |";
    });
    markdown += separatorRow + "\n";

    // Data rows with padding
    data.forEach((row) => {
      const rowData = headers.map((header) => {
        const value = formatValue(
          /** @type {Record<string, any>} */ (row)[header],
        );
        const width = columnWidths[header];

        // Determine padding based on alignment
        const colAlign = alignmentObj[header] || "left";
        let paddedValue;
        if (colAlign === "center") {
          paddedValue = padCenter(value, width);
        } else if (colAlign === "right") {
          paddedValue = padLeft(value, width);
        } else {
          paddedValue = padRight(value, width);
        }

        return paddedValue;
      });

      markdown += "| " + rowData.join(" | ") + " |\n";
    });

    return Buffer.from(markdown, "utf-8");
  }
}
