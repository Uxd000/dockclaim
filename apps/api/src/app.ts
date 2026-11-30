import cors from "cors";
import express, {
  type ErrorRequestHandler,
} from "express";
import helmet from "helmet";

import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";

import { claimRouter } from "./modules/claims/claim.routes.js";

import { supplierRouter } from "./modules/suppliers/supplier.routes.js";

export const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "32kb" }));

app.use("/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/suppliers", supplierRouter);
app.use("/api/claims", claimRouter);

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