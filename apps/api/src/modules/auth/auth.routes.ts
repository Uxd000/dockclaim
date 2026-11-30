import { Router } from "express";

import { requireAuth } from "../../middleware/require-auth.js";
import { loginSchema } from "./auth.schema.js";
import { loginUser } from "./auth.service.js";

export const authRouter = Router();

// POST /api/auth/login
authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid login information.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  const session = await loginUser(
    parsed.data.email,
    parsed.data.password,
  );

  if (!session) {
    res.status(401).json({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
    });
    return;
  }

  res.status(200).json(session);
});

// GET /api/auth/me
authRouter.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    user: req.dockClaimAuth,
  });
});