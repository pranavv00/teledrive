import { z } from 'zod';

export const telegramLoginSchema = z.object({
  id: z.number(),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  photo_url: z.string().optional(),
  auth_date: z.number(),
  hash: z.string(),
});

export const mtprotoInitSchema = z.object({
  phoneNumber: z.string().min(5).max(20),
});

export const mtprotoVerifySchema = z.object({
  phoneNumber: z.string().min(5).max(20),
  phoneCode: z.string().min(1).max(10),
  phoneCodeHash: z.string().min(1),
});

export const mtproto2faSchema = z.object({
  password: z.string().min(1),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const deviceTrustSchema = z.object({
  sessionId: z.string().uuid(),
  deviceName: z.string().min(1).max(100),
});

export const qrStatusSchema = z.object({
  token: z.string().min(1),
});

export type TelegramLoginInput = z.infer<typeof telegramLoginSchema>;
export type MtprotoInitInput = z.infer<typeof mtprotoInitSchema>;
export type MtprotoVerifyInput = z.infer<typeof mtprotoVerifySchema>;
export type Mtproto2faInput = z.infer<typeof mtproto2faSchema>;
export type QrStatusInput = z.infer<typeof qrStatusSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type DeviceTrustInput = z.infer<typeof deviceTrustSchema>;
