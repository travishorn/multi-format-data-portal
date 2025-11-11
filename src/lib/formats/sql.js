import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class SQLConverter extends FormatConverter {
  getMimeType() {
    return "text/x-sql";
  }

  getExtension() {
    return "sql";
  }

  getAlternativeMimeTypes() {
    return ["text/sql", "application/sql"];
  }

  getName() {
    return "SQL";
  }

  /**
   * Sanitizes a string to be a valid SQL identifier
   * @param {string} name
   * @returns {string}
   */
  _sanitizeIdentifier(name) {
    if (!name) return "column";

    // Convert to lowercase and remove or replace special characters, keep alphanumeric and underscores
    let sanitized = String(name)
      .toLowerCase() // Convert to lowercase for snake_case convention
      .replace(/[^a-zA-Z0-9_]/g, "_") // Replace invalid chars with underscore
      .replace(/^[0-9]/, "_$&") // Can't start with number
      .replace(/_+/g, "_") // Collapse multiple underscores into one
      .replace(/^_+|_+$/g, ""); // Remove leading and trailing underscores

    // If empty after sanitization, use default
    if (!sanitized || sanitized === "") {
      return "column";
    }

    return sanitized;
  }

  /**
   * Escapes a string value for SQL (handles quotes and special characters)
   * @param {any} value
   * @returns {string}
   */
  _escapeSQLString(value) {
    if (value === null || value === undefined) {
      return "NULL";
    }

    const str = String(value);
    // Escape single quotes by doubling them
    const escaped = str.replace(/'/g, "''");
    return `'${escaped}'`;
  }

  /**
   * Infers SQL data type from a column's data
   * @param {Array<any>} values
   */
  _inferColumnType(values) {
    // Check if all values are numeric
    const numericPattern = /^-?\d+(\.\d+)?$/;
    let allNumeric = true;
    let hasDecimals = false;
    let maxLength = 0;

    const nonNullValues = values.filter(
      (/** @type {any} */ v) => v !== null && v !== undefined && v !== "",
    );

    if (nonNullValues.length === 0) {
      return "TEXT"; // Default to TEXT if no data
    }

    for (const value of nonNullValues) {
      const str = String(value).trim();

      // Check if it's a pure number (possibly with commas)
      const cleaned = str.replace(/,/g, "");

      if (numericPattern.test(cleaned)) {
        const num = parseFloat(cleaned);
        if (!isNaN(num) && isFinite(num)) {
          if (!Number.isInteger(num)) {
            hasDecimals = true;
          }
        } else {
          allNumeric = false;
        }
      } else {
        allNumeric = false;
      }

      // Track max length for string columns
      if (str.length > maxLength) {
        maxLength = str.length;
      }
    }

    if (allNumeric) {
      if (hasDecimals) {
        return "DECIMAL(18, 6)"; // Use DECIMAL for numbers with decimals
      } else {
        // Check if numbers are within INTEGER range
        const allIntegers = nonNullValues.every((/** @type {any} */ v) => {
          const cleaned = String(v).replace(/,/g, "");
          const num = parseInt(cleaned, 10);
          return !isNaN(num) && num >= -2147483648 && num <= 2147483647;
        });

        if (allIntegers) {
          return "INTEGER";
        } else {
          return "BIGINT";
        }
      }
    }

    // For strings, use VARCHAR with reasonable length or TEXT
    if (maxLength <= 255) {
      // Round up to next 10 for VARCHAR
      const varcharLength = Math.ceil(maxLength / 10) * 10;
      return `VARCHAR(${Math.max(varcharLength, 50)})`;
    } else {
      return "TEXT";
    }
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    const tableName = this._sanitizeIdentifier(
      String(options.tableName || options.sheetName || "data"),
    );
    /** @type {string} */
    const mode = options.mode || "create+insert"; // "create+insert" or "insert-only"

    let sql = "";

    if (!Array.isArray(data) || data.length === 0) {
      if (mode === "create+insert") {
        sql += `-- Table: ${tableName}\n`;
        sql += `-- No data available\n`;
      }
      return Buffer.from(sql, "utf-8");
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);
    const sanitizedHeaders = headers.map((h) => this._sanitizeIdentifier(h));

    // Generate CREATE TABLE statement if needed
    if (mode === "create+insert") {
      sql += `-- Table: ${tableName}\n`;
      sql += `CREATE TABLE IF NOT EXISTS ${tableName} (\n`;

      const columnDefinitions = headers.map((header, index) => {
        // Collect all values for this column to infer type
        const columnValues = data.map(
          (row) => /** @type {Record<string, any>} */ (row)[header],
        );
        const columnType = this._inferColumnType(columnValues);
        const sanitizedHeader = sanitizedHeaders[index];

        return `  ${sanitizedHeader} ${columnType}`;
      });

      sql += columnDefinitions.join(",\n");
      sql += "\n);\n\n";
    }

    // Generate INSERT statements
    sql += `-- Insert data\n`;

    // Build column list
    const columnList = sanitizedHeaders.join(", ");

    // Generate INSERT statements (batch or individual)
    /** @type {number} */
    const batchSize = options.batchSize || 100;

    if (options.batchInserts && data.length > 1) {
      // Batch inserts
      for (let i = 0; i < data.length; i += batchSize) {
        const batch = data.slice(i, i + batchSize);
        sql += `INSERT INTO ${tableName} (${columnList}) VALUES\n`;

        const valueRows = batch.map((row) => {
          const values = headers.map((header) => {
            const value = /** @type {Record<string, any>} */ (row)[header];
            // Check if it's numeric - don't quote numbers
            if (value === null || value === undefined) {
              return "NULL";
            }

            const str = String(value).trim();
            const cleaned = str.replace(/,/g, "");
            const num = parseFloat(cleaned);

            if (!isNaN(num) && isFinite(num) && cleaned === String(num)) {
              return String(num);
            }

            return this._escapeSQLString(value);
          });

          return `  (${values.join(", ")})`;
        });

        sql += valueRows.join(",\n");
        sql += ";\n\n";
      }
    } else {
      // Individual INSERT statements
      data.forEach((row) => {
        const values = headers.map((header) => {
          const value = /** @type {Record<string, any>} */ (row)[header];
          if (value === null || value === undefined) {
            return "NULL";
          }

          const str = String(value).trim();
          const cleaned = str.replace(/,/g, "");
          const num = parseFloat(cleaned);

          // If it's a valid number, use it directly (no quotes)
          if (!isNaN(num) && isFinite(num) && cleaned === String(num)) {
            return String(num);
          }

          return this._escapeSQLString(value);
        });

        sql += `INSERT INTO ${tableName} (${columnList}) VALUES (${values.join(", ")});\n`;
      });
    }

    return Buffer.from(sql, "utf-8");
  }
}
