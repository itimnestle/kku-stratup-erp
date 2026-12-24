import { signOutUser } from '../../lib/supabase';
import { clearV1Cache } from '../hooks';
import { post } from '../api';
import { isIOS, isStandalone } from './pwa';

/** Web Push on this device: support check, opt-in, opt-out and re-sync after sign-in. */
export type PushSupport = 'supported' | 'ios-needs-install' | 'unsupported';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  if (has) return 'supported';
  // iOS/iPadOS 16.4+ offers Web Push only to apps added to the home screen.
  if (isIOS() && !isStandalone()) return 'ios-needs-install';
  return 'unsupported';
}

export function permissionState(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(current: ArrayBuffer | null | undefined, publicKey: string): boolean {
  if (!current) return false;
  const a = new Uint8Array(current);
  const b = keyBytes(publicKey);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function subscribeAndRegister(publicKey: string): Promise<void> {
  const reg = (await registration()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, publicKey)) {
    // The server's key changed (rotation): the old subscription can never be delivered to.
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await post('/push/subscriptions', sub.toJSON());
}

/** Asks for permission (must run from a tap) and registers this device. */
export async function enablePush(publicKey: string): Promise<NotificationPermission> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission;
  await subscribeAndRegister(publicKey);
  return 'granted';
}

/** Re-registers silently when permission was granted earlier (new sign-in, key rotation). */
export async function syncPush(publicKey: string | null): Promise<boolean> {
  if (!publicKey || pushSupport() !== 'supported' || permissionState() !== 'granted') return false;
  try {
    await subscribeAndRegister(publicKey);
    return true;
  } catch {
    return false;
  }
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  await post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * Sign out on a shared device: stop this browser receiving the previous person's
 * notifications and clear the icon badge before the session ends.
 */
export async function signOutEverywhereOnDevice(): Promise<void> {
  await Promise.race([disablePush(), new Promise((r) => setTimeout(r, 2500))]);
  try {
    await (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
  } catch {
    /* best effort */
  }
  clearV1Cache();
  await signOutUser();
}
