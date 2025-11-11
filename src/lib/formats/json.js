import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class JSONConverter extends FormatConverter {
  getMimeType() {
    return "application/json";
  }

  getExtension() {
    return "json";
  }

  getAlternativeMimeTypes() {
    return ["application/x-json", "text/json"];
  }

  getName() {
    return "JSON";
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    const pretty = options.pretty !== false; // Default to pretty printing

    if (pretty) {
      return Buffer.from(JSON.stringify(data, null, 2), "utf-8");
    }
    return Buffer.from(JSON.stringify(data), "utf-8");
  }
}
