import { z } from "zod";

import {
  objectIdSchema,
} from "./chat.validator.js";

export const connectionTargetSchema = z
  .object({
    userId: objectIdSchema,
  })
  .strict();

export const connectionRequestSchema = z
  .object({
    connectionId: objectIdSchema,
  })
  .strict();

export const exactUsernameSchema = z
  .object({
    username: z
      .string()
      .trim()
      .transform((value) =>
        value.replace(/^@/, "").toLowerCase()
      )
      .pipe(
        z
          .string()
          .min(3)
          .max(25)
          .regex(
            /^[a-z0-9_]+$/,
            "Enter a valid username"
          )
      ),
  })
  .strict();