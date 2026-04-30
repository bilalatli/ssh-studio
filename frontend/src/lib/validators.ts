import { z } from 'zod'

export const workspaceNameSchema = z
  .string()
  .min(1, 'Name is required')
  .regex(/^[a-z][a-z0-9_-]*$/, 'lowercase letters, digits, _ and - only; must start with a letter')

export const keyFilenameSchema = z
  .string()
  .min(1, 'Filename is required')
  .regex(/^[A-Za-z0-9._-]+$/, 'letters, digits, dot, dash and underscore only')
  .refine((s) => !s.endsWith('.pub'), '.pub suffix is added automatically')
