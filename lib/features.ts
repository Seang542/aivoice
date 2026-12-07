/**
 * My Voice (voice cloning) needs a paid Google project, so it is off by default.
 * Set NEXT_PUBLIC_ENABLE_MY_VOICE=true in .env (and restart) to turn it on after enabling billing.
 */
export const MY_VOICE_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MY_VOICE === "true"
