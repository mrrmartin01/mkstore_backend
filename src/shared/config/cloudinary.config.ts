import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const CloudinaryEnvSchema = z.object({
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_FOLDER: z.string().default('mk-store'),
});

export const cloudinaryConfig = registerAs('cloudinary', () => {
  const result = CloudinaryEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Cloudinary config validation failed:\n${result.error.toString()}`);
  }
  const env = result.data;
  const enabled = Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: env.CLOUDINARY_API_KEY ?? '',
    apiSecret: env.CLOUDINARY_API_SECRET ?? '',
    folder: env.CLOUDINARY_FOLDER,
    enabled,
  };
});

export type CloudinaryConfig = ReturnType<typeof cloudinaryConfig>;
