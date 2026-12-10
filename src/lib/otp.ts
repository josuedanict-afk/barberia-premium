import { createHmac } from "node:crypto";

export const otpPattern = /^\d{6}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const phonePattern = /^\+?[0-9 ()-]{7,30}$/;

export function otpContact(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  if (clean.length <= 160 && emailPattern.test(clean)) return clean.toLowerCase();
  if (!phonePattern.test(clean)) return null;
  const phone = clean.replace(/[^\d]/g, "");
  return phone.length >= 7 ? phone : null;
}

// Se guarda una firma vinculada al contacto para evitar almacenar el código en claro.
export function otpDigest(contact: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`otp-reserva\0${contact}\0${code}`).digest("hex");
}
