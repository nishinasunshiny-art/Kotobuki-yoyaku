import { z } from "zod";

export const courseSchema = z.object({
  name: z.string().min(1, "コース名は必須です").max(100),
  description: z.string().max(2000).optional(),
  priceYen: z.coerce.number().int().min(0),
  durationMinutes: z.coerce.number().int().min(0).optional(),
  minGuests: z.coerce.number().int().min(1).default(1),
  maxGuests: z.coerce.number().int().min(1).optional(),
  availableDays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  isPublished: z.boolean().default(true),
  lateNightOnly: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
});

export type CourseInput = z.infer<typeof courseSchema>;
