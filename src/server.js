import Fastify from "fastify";
import contentNegotiationPlugin from "./lib/content-negotiation.js";
import resourcesPlugin from "./routes/resources.js";

const server = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || "info",
    transport:
      process.env.NODE_ENV === "development"
        ? {
            target: "pino-pretty",
            options: {
              translateTime: "HH:MM:ss Z",
              ignore: "pid,hostname",
            },
          }
        : undefined,
  },
});

// Register plugins
server.register(contentNegotiationPlugin);
server.register(resourcesPlugin);

// Health check endpoint
server.get("/health", async () => {
  return { status: "ok" };
});

// Root endpoint with API information
server.get("/", async () => {
  return {
    name: "Multi-format Data Portal",
    version: "1.0.0",
    description: "Data portal API for serving data in multiple formats",
    endpoints: {
      resources: "/resources/:resourceName",
      health: "/health",
    },
  };
});

// Error handler
server.setErrorHandler((error, request, reply) => {
  server.log.error(error);

  reply.status(error.statusCode || 500).send({
    error: error.name || "Internal Server Error",
    message: error.message || "An unexpected error occurred",
  });
});

// Not found handler
server.setNotFoundHandler((request, reply) => {
  reply.code(404).send({
    error: "Not Found",
    message: `Route ${request.method} ${request.url} not found`,
    availableEndpoints: [
      "GET /",
      "GET /health",
      "GET /resources/:resourceName",
      "GET /resources/:resourceName.:extension",
      "OPTIONS /resources/:resourceName",
    ],
  });
});

// Start server
const start = async () => {
  try {
    const port = parseInt(process.env.PORT || "3000", 10);
    const host = process.env.HOST || "0.0.0.0";

    await server.listen({ port, host });
    server.log.info(`Server listening on http://${host}:${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

// Handle graceful shutdown
process.on("SIGINT", async () => {
  server.log.info("Shutting down server...");
  await server.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  server.log.info("Shutting down server...");
  await server.close();
  process.exit(0);
});

start();
