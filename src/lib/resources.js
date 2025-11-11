import { formatRegistry } from "./formats/registry.js";

/** @typedef {import('./formats/base.js').FormatConverter} FormatConverter */

/**
 * @typedef {Object} ResourceConfig
 * @property {string} csvPath - Path to CSV file
 * @property {FormatConverter[]} [availableFormats] - Formats available for this resource
 * @property {string} [description] - Optional description
 */

/**
 * Resource Registry - manages available resources and their configurations
 */
class ResourceRegistry {
  constructor() {
    this.resources = new Map();

    // Register the MLB ball parks resource
    this.register("mlb-ball-parks", {
      csvPath: "public/mlb_ball_parks.csv",
      availableFormats: formatRegistry.getAllConverters(), // All formats available
      description: "MLB ball parks and stadiums data",
    });
  }

  /**
   * Registers a new resource
   * @param {string} name - Resource name (used in URL)
   * @param {ResourceConfig} config - Resource configuration
   */
  register(name, config) {
    /** @type {ResourceConfig} */
    const resourceConfig = config;
    if (!config.csvPath) {
      throw new Error(`Resource ${name} must have a csvPath`);
    }

    this.resources.set(name, {
      csvPath: resourceConfig.csvPath,
      availableFormats:
        resourceConfig.availableFormats || formatRegistry.getAllConverters(),
      description: resourceConfig.description || "",
    });
  }

  /**
   * Gets resource configuration
   * @param {string} name - Resource name
   * @returns {ResourceConfig|undefined} Resource configuration or undefined if not found
   */
  get(name) {
    /** @type {ResourceConfig|undefined} */
    return this.resources.get(name);
  }

  /**
   * Checks if a resource exists
   * @param {string} name - Resource name
   * @returns {boolean} True if resource exists
   */
  exists(name) {
    return this.resources.has(name);
  }

  /**
   * Gets all registered resource names
   * @returns {string[]} Array of resource names
   */
  getAllResourceNames() {
    return Array.from(this.resources.keys());
  }

  /**
   * Gets format metadata for a specific resource
   * @param {string} name - Resource name
   * @returns {Array<{mimeType: string, extension: string, name: string}>|undefined}
   */
  getFormatsForResource(name) {
    const resource = this.get(name);
    if (!resource || !resource.availableFormats) {
      return undefined;
    }

    // Get unique converters (avoid duplicates)
    const uniqueConverters = new Set(resource.availableFormats);
    return Array.from(uniqueConverters).map(
      (/** @type {FormatConverter} */ converter) => ({
        mimeType: converter.getMimeType(),
        extension: converter.getExtension(),
        name: converter.getName(),
      }),
    );
  }

  /**
   * Gets the best matching converter for a resource based on Accept header
   * @param {string} name - Resource name
   * @param {string[]} acceptedTypes - Array of accepted MIME types
   * @returns {FormatConverter|undefined} Best matching converter or undefined
   */
  getBestFormatForResource(name, acceptedTypes) {
    const resource = this.get(name);
    if (!resource || !resource.availableFormats) {
      return undefined;
    }

    // Create a temporary registry with only this resource's formats
    const tempRegistry = new Map();
    resource.availableFormats.forEach(
      (/** @type {FormatConverter} */ converter) => {
        tempRegistry.set(converter.getMimeType(), converter);
        converter
          .getAlternativeMimeTypes()
          .forEach((/** @type {string} */ altMimeType) => {
            tempRegistry.set(altMimeType, converter);
          });
      },
    );

    // Find best match
    for (const acceptedType of acceptedTypes) {
      const mimeType = acceptedType.split(";")[0].trim();

      if (tempRegistry.has(mimeType)) {
        return tempRegistry.get(mimeType);
      }

      if (mimeType === "*/*") {
        // Default to JSON for API clients, or first available
        const jsonConverter = resource.availableFormats.find(
          (/** @type {FormatConverter} */ c) =>
            c.getMimeType() === "application/json",
        );
        return jsonConverter || resource.availableFormats[0];
      }

      const [type, subtype] = mimeType.split("/");
      if (subtype === "*") {
        for (const converter of resource.availableFormats) {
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
export const resourceRegistry = new ResourceRegistry();
