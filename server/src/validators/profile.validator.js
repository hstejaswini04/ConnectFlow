import { z } from "zod";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(50).optional(),

    bio: z.string().trim().max(160).optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "Provide at least one profile field.",
    }
  );

export const updatePreferencesSchema = z
  .object({
    theme: z
      .enum(["light", "dark", "system"])
      .optional(),

    accentColor: z
      .enum([
        "#38BFA9",
        "#60A5FA",
        "#A78BFA",
        "#F472B6",
        "#F59E0B",
        "#34D399",
      ])
      .optional(),

    notifications: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "Provide at least one preference.",
    }
  );