import { api } from './session';
const ok = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function pushState(): Promise<'impossible' | 'active' | 'inactive'> {
  if (!ok()) return 'impossible';
  const r = await navigator.serviceWorker.ready; return (await r.pushManager.getSubscription()) ? 'active' : 'inactive';
}
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications refusées dans les réglages du navigateur.');
  const { key } = await api<{ key: string }>('/push/key'), r = await navigator.serviceWorker.ready;
  const sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
  await api('/push', 'POST', { endpoint: sub.endpoint });
}
export async function disablePush() {
  if (!ok()) return; const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (sub) { await api('/push', 'DELETE', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
}
