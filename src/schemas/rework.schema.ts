import { z } from 'zod';

export const ReworkItemSchema = z.object({
  id: z.string().min(1),
  timestampSec: z.number().nonnegative(),
  rangeSec: z.tuple([z.number().nonnegative(), z.number().positive()]),
  userQuote: z.string().min(1, 'Preserve exact user feedback quote'),
  violatedRuleOrGate: z.string().min(1),
  keepItems: z.array(z.string()).default([]),
  actionableFix: z.string().min(4),
  referenceClip: z.string().optional(),
  patchOnlyIfTimingUnchanged: z.boolean().default(false),
});

export const ReworkTicketSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  ticketId: z.string().min(1),
  episodeId: z.string().min(1),
  segmentId: z.string().regex(/^D\d{2,}$/),
  createdAt: z.string(),
  sourceRenderPath: z.string().optional(),
  items: z.array(ReworkItemSchema).min(1),
});

export type ReworkItem = z.infer<typeof ReworkItemSchema>;
export type ReworkTicket = z.infer<typeof ReworkTicketSchema>;
