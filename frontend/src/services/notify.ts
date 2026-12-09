export type Notice = { title: string; message?: string };

type Listener = (notice: Notice) => void;
const listeners = new Set<Listener>();
const pending: Notice[] = [];

export function notify(title: string, message?: string) {
  const notice = { title, message };
  if (listeners.size === 0) {
    pending.push(notice);
    return;
  }
  listeners.forEach((listener) => listener(notice));
}

export function subscribeToNotices(listener: Listener) {
  listeners.add(listener);
  pending.splice(0).forEach(listener);
  return () => { listeners.delete(listener); };
}
