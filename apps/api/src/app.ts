
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";

import {
  hostHeaderValidation,
  originValidation,
  requireBearerAuth,
} from "@modelcontextprotocol/express";

import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { claimRouter } from "./modules/claims/claim.routes.js";
import { supplierRouter } from "./modules/suppliers/supplier.routes.js";

import { mcpTokenVerifier } from "./modules/mcp/mcp.auth.js";
import { createDockClaimMcpServer } from "./modules/mcp/mcp.server.js";

export const app = express();

const localHosts = ["localhost", "127.0.0.1", "[::1]"];

function getAllowlist(value: string | undefined): string[] {
  const configured = value
    ?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  return configured?.length ? configured : localHosts;
}

const allowedMcpHosts = getAllowlist(
  process.env.MCP_ALLOWED_HOSTS,
);

const allowedMcpOrigins = getAllowlist(
  process.env.MCP_ALLOWED_ORIGINS,
);

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "32kb" }));

app.use("/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/suppliers", supplierRouter);
app.use("/api/claims", claimRouter);

const mcpHandler = createMcpHandler(({ authInfo }) =>
  createDockClaimMcpServer(authInfo),
);

const mcpNodeHandler = toNodeHandler(mcpHandler);

app.all(
  "/mcp",
  hostHeaderValidation(allowedMcpHosts),
  originValidation(allowedMcpOrigins),
  requireBearerAuth({ verifier: mcpTokenVerifier }),
  (req, res) => {
    void mcpNodeHandler(req, res, req.body);
  },
);

const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  console.error("Unhandled API error:", error);

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
};

app.use(errorHandler);
