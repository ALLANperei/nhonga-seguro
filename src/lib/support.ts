import { env } from "./env";
export const supportEmail = () => env().SUPPORT_EMAIL || null;
