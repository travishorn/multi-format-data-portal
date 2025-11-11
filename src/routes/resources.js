import fp from "fastify-plugin";
import { loadCSVData } from "../lib/data-loader.js";
import { resourceRegistry } from "../lib/resources.js";

/**
 * @typedef {import('fastify').FastifyInstance} FastifyInstance
 * @typedef {import('fastify').FastifyRequest} FastifyRequest
 * @typedef {import('fastify').FastifyReply} FastifyReply
 * @typedef {import('../lib/formats/base.js').FormatConverter} FormatConverter
 */

/**
 * @typedef {Object} FastifyWithNegotiation
 * @property {(request: FastifyRequest, resourceName: string) => { converter: FormatConverter, mimeType: string } | null} negotiateFormat
 * @property {(resourceName: string, requestUrlOrRequest: string | FastifyRequest) => string[]} generateLinkHeaders
 */

/**
 * @typedef {FastifyInstance & FastifyWithNegotiation} FastifyExtended
 */

/**
 * Resource routes plugin
 * Handles GET and OPTIONS requests for /resources/:resourceName
 * @param {FastifyExtended} fastify
 */
async function resourcesPlugin(fastify) {
  /**
   * GET /resources/:resourceName
   * Returns resource data in the requested format
   */
  fastify.get(
    "/resources/:resourceName",
    async (
      /** @type {FastifyRequest} */ request,
      /** @type {FastifyReply} */ reply,
    ) => {
      const { resourceName } = /** @type {{resourceName: string}} */ (
        request.params
      );

      // Check if resource exists
      if (!resourceRegistry.exists(resourceName)) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
          availableResources: resourceRegistry.getAllResourceNames(),
        });
      }

      // Negotiate format
      const format = /** @type {FastifyExtended} */ (fastify).negotiateFormat(
        request,
        resourceName,
      );

      if (!format) {
        // 406 Not Acceptable
        const availableFormats =
          resourceRegistry.getFormatsForResource(resourceName);
        return reply.code(406).send({
          error: "No acceptable format found",
          resource: resourceName,
          requestedTypes: request.headers.accept || "*/*",
          availableFormats: availableFormats || [],
        });
      }

      // Load data
      const resource = resourceRegistry.get(resourceName);
      if (!resource) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
          availableResources: resourceRegistry.getAllResourceNames(),
        });
      }
      let data;
      try {
        data = await loadCSVData(resource.csvPath);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return reply.code(500).send({
          error: "Failed to load resource data",
          message: message,
        });
      }

      // Convert to requested format
      let convertedData;
      try {
        convertedData = await format.converter.convert(data, {
          sheetName: resourceName,
          tableName: resourceName,
          pretty: true,
          resourceDescription: resource.description || "",
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return reply.code(500).send({
          error: "Failed to convert data to requested format",
          message: message,
        });
      }

      // Set response headers
      reply.type(format.mimeType);

      // Add Link headers for format alternatives
      const linkHeaders = /** @type {FastifyExtended} */ (
        fastify
      ).generateLinkHeaders(resourceName, request.url);
      if (linkHeaders.length > 0) {
        reply.header("Link", linkHeaders.join(", "));
      }

      // Add Content-Disposition header for file downloads (XLSX and PDF)
      const extension = format.converter.getExtension();
      if (extension === "xlsx" || extension === "pdf") {
        reply.header(
          "Content-Disposition",
          `attachment; filename="${resourceName}.${extension}"`,
        );
      }

      return convertedData;
    },
  );

  /**
   * OPTIONS /resources/:resourceName
   * Returns information about available formats for the resource
   */
  fastify.options(
    "/resources/:resourceName",
    async (
      /** @type {FastifyRequest} */ request,
      /** @type {FastifyReply} */ reply,
    ) => {
      const { resourceName } = /** @type {{resourceName: string}} */ (
        request.params
      );

      // Check if resource exists
      if (!resourceRegistry.exists(resourceName)) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
          availableResources: resourceRegistry.getAllResourceNames(),
        });
      }

      const resource = resourceRegistry.get(resourceName);
      if (!resource) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
          availableResources: resourceRegistry.getAllResourceNames(),
        });
      }
      const formats = resourceRegistry.getFormatsForResource(resourceName);
      if (!formats) {
        return reply.code(500).send({
          error: "Unable to get formats for resource",
        });
      }

      // Set Allow header
      reply.header("Allow", "GET, OPTIONS");

      // Generate Link headers
      // Extract port from Host header if present, otherwise use default ports
      const hostHeader = request.headers.host || "";
      const portMatch = hostHeader.match(/:(\d+)$/);
      const port = portMatch ? portMatch[1] : null;
      const baseUrl =
        request.protocol +
        "://" +
        request.hostname +
        (port && port !== "80" && port !== "443" ? `:${port}` : "");
      const resourcePath = `/resources/${resourceName}`;
      const linkHeaders = formats.map((format) => {
        const url = `${baseUrl}${resourcePath}.${format.extension}`;
        return `<${url}>; rel="alternate"; type="${format.mimeType}"`;
      });

      if (linkHeaders.length > 0) {
        reply.header("Link", linkHeaders.join(", "));
      }

      // Return JSON metadata
      return {
        resource: resourceName,
        description: resource.description,
        availableFormats: formats.map((format) => ({
          mimeType: format.mimeType,
          extension: format.extension,
          name: format.name,
          url: `${baseUrl}${resourcePath}`,
        })),
        methods: ["GET", "OPTIONS"],
      };
    },
  );

  /**
   * GET /resources/:resourceName.:extension
   * Alternative endpoint for explicit format selection via extension
   */
  fastify.get(
    "/resources/:resourceName.:extension",
    async (
      /** @type {FastifyRequest} */ request,
      /** @type {FastifyReply} */ reply,
    ) => {
      const { resourceName, extension } =
        /** @type {{resourceName: string, extension: string}} */ (
          request.params
        );

      // Check if resource exists
      if (!resourceRegistry.exists(resourceName)) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
          availableResources: resourceRegistry.getAllResourceNames(),
        });
      }

      // Find converter by extension
      const formats = resourceRegistry.getFormatsForResource(resourceName);
      if (!formats) {
        return reply.code(404).send({
          error: "Resource not found",
          resource: resourceName,
        });
      }
      const format = formats.find((f) => f.extension === extension);

      if (!format) {
        return reply.code(404).send({
          error: "Format not found",
          resource: resourceName,
          extension: extension,
          availableFormats: formats,
        });
      }

      // Get the converter from registry
      const resource = resourceRegistry.get(resourceName);
      if (!resource || !resource.availableFormats) {
        return reply.code(500).send({
          error: "Resource configuration error",
        });
      }
      const converter = resource.availableFormats.find(
        (/** @type {import('../lib/formats/base.js').FormatConverter} */ c) =>
          c.getExtension() === extension,
      );

      if (!converter) {
        return reply.code(500).send({
          error: "Converter not available",
        });
      }

      // Load data
      let data;
      try {
        data = await loadCSVData(resource.csvPath);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return reply.code(500).send({
          error: "Failed to load resource data",
          message: message,
        });
      }

      // Convert to requested format
      let convertedData;
      try {
        convertedData = await converter.convert(data, {
          sheetName: resourceName,
          tableName: resourceName,
          pretty: true,
          resourceDescription: resource.description || "",
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return reply.code(500).send({
          error: "Failed to convert data to requested format",
          message: message,
        });
      }

      // Set response headers
      reply.type(format.mimeType);

      // Add Link headers
      const linkHeaders = /** @type {FastifyExtended} */ (
        fastify
      ).generateLinkHeaders(resourceName, request.url);
      if (linkHeaders.length > 0) {
        reply.header("Link", linkHeaders.join(", "));
      }

      // Add Content-Disposition header for file downloads
      if (extension === "xlsx" || extension === "pdf") {
        reply.header(
          "Content-Disposition",
          `attachment; filename="${resourceName}.${extension}"`,
        );
      }

      return convertedData;
    },
  );
}

// @ts-ignore - Fastify plugin type inference doesn't work well with decorated instances
export default fp(resourcesPlugin, {
  name: "resources",
});
