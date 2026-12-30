import { Capacitor, registerPlugin } from '@capacitor/core';
import { getProfile } from './profileService';

export const BRAND_COLORS = Object.freeze(["#8b7cf6","#f472b6","#60a5fa","#34d399","#fbbf24","#fb7185","#2dd4bf","#fb923c"]);
export const DEFAULT_BRAND_COLOR = BRAND_COLORS[0];
export function normalizeBrandColor(value) {
  const color = typeof value === 'string' ? value.toLowerCase().trim() : '';
  return BRAND_COLORS.includes(color) ? color : DEFAULT_BRAND_COLOR;
}

const NativeBrand = registerPlugin('TheTimeBrand');
let queue = Promise.resolve();
let lastApplied;
export function syncAndroidBrandColor(value) {
  const color = normalizeBrandColor(value);
  if (Capacitor.getPlatform() !== 'android') return Promise.resolve();
  const task = queue.then(async () => {
    if (lastApplied === color) return;
    const result = await NativeBrand.setLauncherColor({ color });
    lastApplied = normalizeBrandColor(result.color);
    return result;
  });
  queue = task.catch(() => {});
  return task;
}

export async function getNotificationBranding() {
  // Tinted by Android according to its notification template / system settings.
  const profile = await getProfile();
  return { smallIcon: 'ic_stat_thetime', iconColor: normalizeBrandColor(profile.favoriteColor) };
}
