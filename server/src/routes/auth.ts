import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { User } from "../models/User.js";

export const authRouter = Router();

const credentialsSchema = z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
  password: z.string().min(8).max(128),
});
const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(1).max(80),
});

function setSession(response: import("express").Response, userId: string) {
  const token = jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: "1d" });
  response.cookie("finbuddy_session", token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function publicUser(user: { _id: unknown; name: string; email: string }) {
  return { id: String(user._id), name: user.name, email: user.email };
}

authRouter.post("/register", asyncHandler(async (request, response) => {
  const input = registerSchema.parse(request.body);
  const existing = await User.exists({ email: input.email });
  if (existing) throw new HttpError(409, "An account with that email already exists.");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({ name: input.name, email: input.email, passwordHash });
  setSession(response, String(user._id));
  response.status(201).json({ user: publicUser(user) });
}));

authRouter.post("/login", asyncHandler(async (request, response) => {
  const input = credentialsSchema.parse(request.body);
  const user = await User.findOne({ email: input.email }).select("+passwordHash");
  const validPassword = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !validPassword) throw new HttpError(401, "Email or password is incorrect.");
  setSession(response, String(user._id));
  response.json({ user: publicUser(user) });
}));

authRouter.post("/logout", (_request, response) => {
  response.clearCookie("finbuddy_session", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  response.status(204).end();
});

authRouter.get("/me", requireAuth, asyncHandler(async (request, response) => {
  const user = await User.findById(request.userId);
  if (!user) throw new HttpError(401, "Your account could not be found. Please sign in again.");
  response.json({ user: publicUser(user) });
}));
