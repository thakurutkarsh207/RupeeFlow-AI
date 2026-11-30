import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function asyncHandler(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({ message: "That resource was not found." });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    response.status(400).json({ message: "Invalid JSON body." });
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({ message: error.issues[0]?.message ?? "Invalid request." });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
    return;
  }
  if (error instanceof Error && error.name === "ValidationError") {
    response.status(400).json({ message: error.message });
    return;
  }
  if (error instanceof Error && "code" in error && error.code === 11000) {
    response.status(409).json({ message: "An account with that email already exists." });
    return;
  }
  console.error("Unhandled API error", error);
  response.status(500).json({ message: "Something went wrong. Please try again." });
};
