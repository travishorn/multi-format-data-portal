import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class XMLConverter extends FormatConverter {
  getMimeType() {
    return "application/xml";
  }

  getExtension() {
    return "xml";
  }

  getAlternativeMimeTypes() {
    return ["text/xml"];
  }

  getName() {
    return "XML";
  }

  /**
   * Sanitizes a string to be a valid XML element name
   * @param {string} name
   * @returns {string}
   */
  _sanitizeElementName(name) {
    // Replace invalid characters with underscores
    // XML names must start with letter or underscore, then letters, digits, hyphens, underscores, or periods
    let sanitized = String(name)
      .replace(/^[^a-zA-Z_]/g, "_") // Replace leading invalid chars
      .replace(/[^a-zA-Z0-9._-]/g, "_"); // Replace invalid chars with underscore

    // Ensure it doesn't start with xml (case-insensitive) as it's reserved
    if (/^xml/i.test(sanitized)) {
      sanitized = "_" + sanitized;
    }

    return sanitized || "field";
  }

  /**
   * Escapes XML entities
   * @param {any} str
   * @returns {string}
   */
  _escapeXML(str) {
    if (str === null || str === undefined) {
      return "";
    }
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  /**
   * Indents a line based on depth
   * @param {number} depth
   * @returns {string}
   */
  _indent(depth) {
    return "  ".repeat(depth);
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    /** @type {string} */
    const rootElement = options.rootElement || "data";
    /** @type {string} */
    const rowElement = options.rowElement || "record";
    /** @type {boolean} */
    const pretty = options.pretty !== false; // Default to pretty printing

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';

    if (pretty) {
      xml += `\n<${this._sanitizeElementName(rootElement)}>\n`;
    } else {
      xml += `<${this._sanitizeElementName(rootElement)}>`;
    }

    if (!Array.isArray(data) || data.length === 0) {
      if (pretty) {
        xml += "</" + this._sanitizeElementName(rootElement) + ">\n";
      } else {
        xml += "</" + this._sanitizeElementName(rootElement) + ">";
      }
      return Buffer.from(xml, "utf-8");
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);
    const sanitizedHeaders = headers.map((h) => this._sanitizeElementName(h));

    data.forEach((row) => {
      if (pretty) {
        xml += this._indent(1) + `<${this._sanitizeElementName(rowElement)}>\n`;
      } else {
        xml += `<${this._sanitizeElementName(rowElement)}>`;
      }

      headers.forEach((header, colIndex) => {
        const value = /** @type {Record<string, any>} */ (row)[header];
        const escapedValue = this._escapeXML(value);
        const elementName = sanitizedHeaders[colIndex];

        if (pretty) {
          xml +=
            this._indent(2) +
            `<${elementName}>${escapedValue}</${elementName}>\n`;
        } else {
          xml += `<${elementName}>${escapedValue}</${elementName}>`;
        }
      });

      if (pretty) {
        xml +=
          this._indent(1) + `</${this._sanitizeElementName(rowElement)}>\n`;
      } else {
        xml += `</${this._sanitizeElementName(rowElement)}>`;
      }
    });

    if (pretty) {
      xml += `</${this._sanitizeElementName(rootElement)}>\n`;
    } else {
      xml += `</${this._sanitizeElementName(rootElement)}>`;
    }

    return Buffer.from(xml, "utf-8");
  }
}
