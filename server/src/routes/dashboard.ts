import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errors.js";
import { getDashboard } from "../services/dashboard.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get("/", asyncHandler(async (request, response) => {
  const { period } = z.object({ period: z.enum(["day", "week", "month", "year"]).default("month") }).parse(request.query);
  const dashboard = await getDashboard(request.userId!, period);
  response.json(dashboard);
}));
