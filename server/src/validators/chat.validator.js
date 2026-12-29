import { z } from "zod";

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ID")
  .transform((id) => id.toLowerCase());

export const createPrivateSchema = z
  .object({
    userId: objectIdSchema,
  })
  .strict();

export const createGroupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Group name is too short")
      .max(80, "Group name is too long"),

    memberIds: z
      .array(objectIdSchema)
      .min(2, "Select at least two other members")
      .max(49, "Too many group members")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate members are not allowed"
      ),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    conversationId: objectIdSchema,

    clientMessageId: z
      .string()
      .uuid("Invalid client message ID"),

    content: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(4000, "Message is too long"),

    replyTo: objectIdSchema.optional().nullable(),
  })
  .strict();

export const editMessageSchema = z
  .object({
    messageId: objectIdSchema,

    content: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(4000, "Message is too long"),
  })
  .strict();

export const messageIdSchema = z
  .object({
    messageId: objectIdSchema,
  })
  .strict();

export const conversationIdSchema = z
  .object({
    conversationId: objectIdSchema,
  })
  .strict();

export const typingSchema = z
  .object({
    conversationId: objectIdSchema,
    isTyping: z.boolean(),
  })
  .strict();

export const userSearchSchema = z
  .object({
    q: z.string().trim().min(1).max(50),
  })
  .strict();

export const messageHistorySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(30),

    before: objectIdSchema.optional(),
  })
  .strict();