import { CSVConverter } from "./csv.js";
import { JSONConverter } from "./json.js";
import { XLSXConverter } from "./xlsx.js";
import { MarkdownConverter } from "./markdown.js";
import { HTMLConverter } from "./html.js";
import { PDFConverter } from "./pdf.js";
import { XMLConverter } from "./xml.js";
import { GeoJSONConverter } from "./geojson.js";
import { SQLConverter } from "./sql.js";

/** @typedef {import('./base.js').FormatConverter} FormatConverter */

/**
 * Format Registry - manages available formats and their converters
 */
class FormatRegistry {
  constructor() {
    this.converters = new Map();
    this.defaultFormats = [
      new CSVConverter(),
      new JSONConverter(),
      new XLSXConverter(),
      new MarkdownConverter(),
      new HTMLConverter(),
      new PDFConverter(),
      new XMLConverter(),
      new GeoJSONConverter(),
      new SQLConverter(),
    ];

    // Register default formats
    this.defaultFormats.forEach((format) => {
      this.register(format);
    });
  }

  /**
   * Registers a format converter
   * @param {FormatConverter} converter - The format converter to register
   */
  register(converter) {
    const mimeType = converter.getMimeType();
    this.converters.set(mimeType, converter);

    // Also register alternative MIME types
    const alternatives = converter.getAlternativeMimeTypes();
    alternatives.forEach((altMimeType) => {
      this.converters.set(altMimeType, converter);
    });
  }

  /**
   * Gets a converter by MIME type
   * @param {string} mimeType - MIME type to lookup
   * @returns {FormatConverter|undefined} The converter or undefined if not found
   */
  getConverter(mimeType) {
    return this.converters.get(mimeType);
  }

  /**
   * Gets all registered converters
   * @returns {FormatConverter[]} Array of all converters
   */
  getAllConverters() {
    // Return unique converters (avoid duplicates from alternative MIME types)
    const uniqueConverters = new Set();
    this.converters.forEach((converter) => {
      uniqueConverters.add(converter);
    });
    return Array.from(uniqueConverters);
  }

  /**
   * Gets format metadata for all registered formats
   * @returns {Array<{mimeType: string, extension: string, name: string}>}
   */
  getFormatMetadata() {
    const uniqueConverters = new Set();
    this.converters.forEach((converter) => {
      uniqueConverters.add(converter);
    });

    return Array.from(uniqueConverters).map((converter) => ({
      mimeType: converter.getMimeType(),
      extension: converter.getExtension(),
      name: converter.getName(),
    }));
  }

  /**
   * Checks if a MIME type is supported
   * @param {string} mimeType - MIME type to check
   * @returns {boolean} True if supported
   */
  isSupported(mimeType) {
    return this.converters.has(mimeType);
  }

  /**
   * Gets the best matching converter for a given Accept header value
   * Uses a simple matching algorithm (can be enhanced with quality values)
   * @param {string[]} acceptedTypes - Array of accepted MIME types
   * @returns {FormatConverter|undefined} Best matching converter
   */
  getBestMatch(acceptedTypes) {
    for (const acceptedType of acceptedTypes) {
      // Handle quality values (e.g., "application/json;q=0.9")
      const mimeType = acceptedType.split(";")[0].trim();

      // Exact match
      if (this.converters.has(mimeType)) {
        return this.converters.get(mimeType);
      }

      // Wildcard match (e.g., "*/*", "application/*")
      if (mimeType === "*/*") {
        // Return first available converter (default to JSON for API clients)
        return (
          this.getConverter("application/json") || this.getAllConverters()[0]
        );
      }

      const [type, subtype] = mimeType.split("/");
      if (subtype === "*") {
        // Type wildcard (e.g., "application/*")
        for (const converter of this.converters.values()) {
          const converterMimeType = converter.getMimeType();
          if (converterMimeType.startsWith(type + "/")) {
            return converter;
          }
        }
      }
    }

    return undefined;
  }
}

// Export singleton instance
export const formatRegistry = new FormatRegistry();
