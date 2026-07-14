import { z } from "zod";

import { normalizeDomain } from "./search-scope";
import type { JsonValue } from "./types";

export const searchSourceTypeSchema = z.enum(["people", "companies"]);

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema).max(10_000),
    z.record(z.string().min(1).max(256), jsonValueSchema),
  ]),
);

export const jsonObjectSchema = z.record(
  z.string().min(1).max(256),
  jsonValueSchema,
);

export const connectRequestSchema = z.strictObject({
  apiKey: z.string().trim().min(1, "Enter a Clay API key.").max(2_048),
});

const domainSchema = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .transform((value, context) => {
    const normalized = normalizeDomain(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message: "Enter a valid company domain.",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const searchRequestSchema = z.strictObject({
  sourceType: searchSourceTypeSchema,
  filters: jsonObjectSchema.default({}),
  limit: z.number().int().min(1).max(500).default(20),
  bookDomains: z
    .array(domainSchema)
    .min(1)
    .max(5_000)
    .transform((domains) => [...new Set(domains)])
    .optional(),
});

export const searchPageRequestSchema = z.strictObject({
  limit: z.number().int().min(1).max(500).default(20),
});

export const searchIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "Invalid search id.");

export const routineIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "Invalid routine id.");

export const routineRunRequestSchema = z.strictObject({
  routineId: routineIdSchema,
  items: z
    .array(
      z.strictObject({
        id: z.string().trim().min(1).max(64),
        inputs: jsonObjectSchema,
      }),
    )
    .min(1)
    .max(100),
  webhookId: z.string().trim().min(1).max(64).optional(),
});

export const routineResultsQuerySchema = z.strictObject({
  cursor: z.string().min(1).max(4_096).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const configPutRequestSchema = z.strictObject({
  config: jsonObjectSchema,
});
