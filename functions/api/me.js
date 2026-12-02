import { json, sessionUser, isAdmin } from '../_lib/util.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ user: null, configured: false });
  const user = await sessionUser(env, request);
  return json({ user, configured: !!env.TELEGRAM_BOT_TOKEN, admin: isAdmin(env, user) });
}
