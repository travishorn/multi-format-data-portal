import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class GeoJSONConverter extends FormatConverter {
  getMimeType() {
    return "application/geo+json";
  }

  getExtension() {
    return "geojson";
  }

  getAlternativeMimeTypes() {
    return ["application/vnd.geo+json"];
  }

  getName() {
    return "GeoJSON";
  }

  /**
   * Detects coordinate columns in the data
   * @param {string[]} headers
   * @returns {{latIndex: number, lonIndex: number, latHeader: string | null, lonHeader: string | null}}
   */
  _detectCoordinateColumns(headers) {
    const lowerHeaders = headers.map((h) => h.toLowerCase());

    let latIndex = -1;
    let lonIndex = -1;
    let latHeader = null;
    let lonHeader = null;

    // Try exact matches first (case-insensitive), then word-boundary matches
    const latPatterns = ["latitude", "lat", "y"];

    for (let i = 0; i < lowerHeaders.length; i++) {
      const lower = lowerHeaders[i];

      // Check for latitude - prioritize exact matches
      if (latIndex === -1) {
        const exactMatch = latPatterns.find((p) => lower === p);
        // For partial matches, check word boundaries to avoid false matches (e.g., "Long Name")
        const partialMatch = latPatterns.find((p) => {
          if (exactMatch) return false;
          // Match if column starts with pattern followed by space, end, or non-word char
          return (
            lower === p ||
            lower.startsWith(p + " ") ||
            lower.startsWith(p + "_") ||
            lower === p ||
            lower === p + "itude" ||
            lower === p + "itude"
          );
        });

        if (exactMatch || partialMatch) {
          latIndex = i;
          latHeader = headers[i];
        }
      }

      // Check for longitude - prioritize exact matches, avoid matching "Long Name"
      if (lonIndex === -1) {
        // Exact match for "longitude"
        if (lower === "longitude") {
          lonIndex = i;
          lonHeader = headers[i];
        }
        // Exact match for "lon" or "lng"
        else if (lower === "lon" || lower === "lng") {
          lonIndex = i;
          lonHeader = headers[i];
        }
        // Check for "x" coordinate (only exact match to avoid false positives)
        else if (lower === "x") {
          lonIndex = i;
          lonHeader = headers[i];
        }
      }
    }

    return { latIndex, lonIndex, latHeader, lonHeader };
  }

  /**
   * Validates if a value is a valid coordinate
   * @param {any} value
   * @param {boolean} isLatitude
   * @returns {boolean}
   */
  _isValidCoordinate(value, isLatitude) {
    if (value === null || value === undefined || value === "") {
      return false;
    }

    // Handle both number types and string representations
    let num;
    if (typeof value === "number") {
      num = value;
    } else {
      // Try parsing as float, handling commas and whitespace
      const cleaned = String(value).trim().replace(/,/g, "");
      num = parseFloat(cleaned);
    }

    if (isNaN(num) || !isFinite(num)) {
      return false;
    }

    if (isLatitude) {
      return num >= -90 && num <= 90;
    } else {
      return num >= -180 && num <= 180;
    }
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    const pretty = options.pretty !== false; // Default to pretty printing

    /** @type {{type: string, features: any[]}} */
    const geojson = {
      type: "FeatureCollection",
      features: [],
    };

    if (!Array.isArray(data) || data.length === 0) {
      return Buffer.from(
        pretty ? JSON.stringify(geojson, null, 2) : JSON.stringify(geojson),
        "utf-8",
      );
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);
    const coordInfo = this._detectCoordinateColumns(headers);

    // If we found coordinate columns, create Point geometries
    const hasCoordinates = coordInfo.latIndex >= 0 && coordInfo.lonIndex >= 0;

    data.forEach((row) => {
      /** @type {any} */
      const feature = {
        type: "Feature",
        geometry: null,
        properties: {},
      };

      // Build properties from all non-coordinate columns
      headers.forEach((header, index) => {
        // Skip coordinate columns - they go in geometry
        if (index === coordInfo.latIndex || index === coordInfo.lonIndex) {
          return;
        }

        /** @type {Record<string, any>} */
        const props = feature.properties;
        props[header] = /** @type {Record<string, any>} */ (row)[header];
      });

      // Create geometry if coordinates are available and valid
      if (hasCoordinates && coordInfo.latHeader && coordInfo.lonHeader) {
        const lat = /** @type {Record<string, any>} */ (row)[
          coordInfo.latHeader
        ];
        const lon = /** @type {Record<string, any>} */ (row)[
          coordInfo.lonHeader
        ];

        if (
          this._isValidCoordinate(lat, true) &&
          this._isValidCoordinate(lon, false)
        ) {
          // Ensure coordinates are numbers
          let latNum =
            typeof lat === "number"
              ? lat
              : parseFloat(String(lat).replace(/,/g, ""));
          let lonNum =
            typeof lon === "number"
              ? lon
              : parseFloat(String(lon).replace(/,/g, ""));

          // Double-check they're valid numbers
          if (
            !isNaN(latNum) &&
            !isNaN(lonNum) &&
            isFinite(latNum) &&
            isFinite(lonNum)
          ) {
            feature.geometry = {
              type: "Point",
              coordinates: [lonNum, latNum], // GeoJSON order: [longitude, latitude]
            };
          }
        }
      }

      geojson.features.push(feature);
    });

    return Buffer.from(
      pretty ? JSON.stringify(geojson, null, 2) : JSON.stringify(geojson),
      "utf-8",
    );
  }
}
