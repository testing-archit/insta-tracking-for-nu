// The building blocks every record shape is made from.
import { z } from 'zod';

export const s = (max = 400) => z.string().max(max).default('');
export const id = z.string().max(64);
export const ref = id.default('');
export const ids = z.array(id).max(200).default([]);
export const day = z.string().regex(/^(\d{4}-\d\d-\d\d)?$/).default('');
export const opt = <T extends readonly [string, ...string[]]>(v: T) => z.enum(v).or(z.literal('')).default('');
export const num = z.number().finite().min(0).max(1e6);
export const check = z.object({ id, text: s(2000), done: z.boolean().default(false) });
export const checks = z.array(check).max(200).default([]);
export const base = { id, updatedAt: z.number().finite(), deleted: z.boolean().optional(), sample: z.boolean().optional() };
export const rec = <K extends string, S extends z.ZodRawShape>(kind: K, shape: S) => z.object({ ...base, kind: z.literal(kind), ...shape });
