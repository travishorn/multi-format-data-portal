/**
 * @typedef {Object} ConvertOptions
 * @property {string} [sheetName] - Sheet name for spreadsheet formats
 * @property {string} [tableName] - Table name for SQL format
 * @property {boolean} [pretty] - Whether to pretty-print output
 * @property {string} [resourceDescription] - Resource description
 * @property {string} [rootElement] - Root element name for XML
 * @property {string} [rowElement] - Row element name for XML
 * @property {string|Object<string, string>} [alignment] - Alignment for markdown tables
 * @property {string} [mode] - Mode for SQL (create+insert or insert-only)
 * @property {number} [batchSize] - Batch size for SQL inserts
 * @property {boolean} [batchInserts] - Whether to use batch inserts in SQL
 */

/**
 * Base class for format converters
 * All format converters must implement this interface
 */
export class FormatConverter {
  /**
   * Gets the MIME type for this format
   * @returns {string} MIME type
   */
  getMimeType() {
    throw new Error("getMimeType() must be implemented by subclass");
  }

  /**
   * Gets the file extension for this format
   * @returns {string} File extension (without dot)
   */
  getExtension() {
    throw new Error("getExtension() must be implemented by subclass");
  }

  /**
   * Gets alternative MIME types this format can be identified as
   * @returns {string[]} Array of MIME type strings
   */
  getAlternativeMimeTypes() {
    return [];
  }

  /**
   * Converts data to this format
   * @param {Array<Object>} _data - Data to convert (array of objects)
   * @param {ConvertOptions} [_options] - Conversion options
   * @returns {Promise<Buffer>} Converted data as Buffer
   */
  // eslint-disable-next-line no-unused-vars
  async convert(_data, _options) {
    throw new Error("convert() must be implemented by subclass");
  }

  /**
   * Gets a human-readable name for this format
   * @returns {string} Format name
   */
  getName() {
    throw new Error("getName() must be implemented by subclass");
  }
}
