// Links to creators' social profiles, built from the platform and handle they entered.

const PROFILE_URLS: Record<string, (handle: string) => string> = {
  TikTok: (h) => `https://www.tiktok.com/@${h}`,
  Instagram: (h) => `https://www.instagram.com/${h}`,
  YouTube: (h) => `https://www.youtube.com/@${h}`,
  Facebook: (h) => `https://www.facebook.com/${h}`,
  X: (h) => `https://x.com/${h}`,
};

/** What to call a platform: the site's own name for "Other" ("Substack"), else the platform. */
export function platformName(p: { platform: string; site_name?: string | null }) {
  return p.platform === 'Other' && p.site_name?.trim() ? p.site_name.trim() : p.platform;
}

/** The profile link for a handle, or null for "Other" platforms we can't link to. */
export function profileUrl(platform: string, handle: string) {
  const bare = handle.trim().replace(/^@+/, '');
  if (!bare || /\s/.test(bare)) return null;
  const build = PROFILE_URLS[platform];
  return build ? build(encodeURIComponent(bare)) : null;
}
