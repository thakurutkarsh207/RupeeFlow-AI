import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errors.js";
import { answerFinanceQuestion } from "../services/assistant.js";

export const assistantRouter = Router();
assistantRouter.use(requireAuth);

assistantRouter.post("/", asyncHandler(async (request, response) => {
  const { question } = z.object({ question: z.string().trim().min(1).max(500) }).parse(request.body);
  response.json(await answerFinanceQuestion(request.userId!, question));
}));
