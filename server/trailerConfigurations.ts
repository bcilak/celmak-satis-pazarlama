import {z} from 'zod';
export const trailerSchema=z.object({profileId:z.string().max(40),options:z.array(z.string().max(40)).max(50),notes:z.string().trim().max(500).default('')}).strict().nullable().optional();
