import fp from "fastify-plugin";
import { resourceRegistry } from "./resources.js";

/**
 * @typedef {import('fastify').FastifyInstance} FastifyInstance
 * @typedef {import('fastify').FastifyRequest} FastifyRequest
 * @typedef {import('./formats/base.js').FormatConverter} FormatConverter
 */

/**
 * @typedef {Object} FormatInfo
 * @property {FormatConverter} converter
 * @property {string} mimeType
 */

/**
 * Content negotiation plugin for Fastify
 * Handles Accept header parsing and format selection
 * @param {FastifyInstance} fastify
 */
async function contentNegotiationPlugin(fastify) {
  /**
   * Negotiates the best format based on Accept header
   * @param {FastifyRequest} request - Fastify request object
   * @param {string} resourceName - Resource name
   * @returns {FormatInfo | null} Format info or null if no match
   */
  function negotiateFormat(request, resourceName) {
    // Get Accept header
    const acceptHeader = request.headers.accept || "*/*";

    // Parse Accept header - handle quality values
    const acceptedTypes = acceptHeader
      .split(",")
      .map((type) => type.trim())
      .sort((a, b) => {
        // Sort by quality value (q parameter) - higher quality first
        const getQuality = (/** @type {string} */ type) => {
          const qMatch = type.match(/;q=([\d.]+)/);
          return qMatch ? parseFloat(qMatch[1]) : 1.0;
        };
        return getQuality(b) - getQuality(a);
      });

    // Get best matching converter
    const converter = resourceRegistry.getBestFormatForResource(
      resourceName,
      acceptedTypes,
    );

    if (!converter) {
      return null;
    }

    return {
      converter,
      mimeType: converter.getMimeType(),
    };
  }

  /**
   * Generates Link headers for format alternatives
   * @param {string} resourceName - Resource name
   * @param {string | FastifyRequest} requestUrlOrRequest - Request URL path or Fastify request object
   * @returns {string[]} Array of Link header values
   */
  function generateLinkHeaders(resourceName, requestUrlOrRequest) {
    const formats = resourceRegistry.getFormatsForResource(resourceName);
    if (!formats) {
      return [];
    }

    // Handle both string URL and request object
    let basePath;
    if (typeof requestUrlOrRequest === "string" || !requestUrlOrRequest) {
      const urlStr = String(requestUrlOrRequest || "");
      // Remove query string if present
      basePath = urlStr.split("?")[0];
      // If it's a relative path starting with /, use it directly
      if (!basePath.startsWith("/")) {
        basePath = "/" + basePath;
      }
    } else {
      // Request object - use the pathname
      basePath = requestUrlOrRequest.url.split("?")[0];
    }

    return formats.map((format) => {
      // Remove existing extension if present, then add new one
      const pathWithoutExt = basePath.replace(/\.\w+$/, "");
      const url = `${pathWithoutExt}.${format.extension}`;
      return `<${url}>; rel="alternate"; type="${format.mimeType}"`;
    });
  }

  // Decorate fastify instance with helper methods
  fastify.decorate("negotiateFormat", negotiateFormat);
  fastify.decorate("generateLinkHeaders", generateLinkHeaders);
}

export default fp(contentNegotiationPlugin, {
  name: "content-negotiation",
});
