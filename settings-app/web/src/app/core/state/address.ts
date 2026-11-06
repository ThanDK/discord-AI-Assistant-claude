// The key from settings.cmd comes in the address (#k=...). It leaves the address here, before the router
// starts: the router would carry it along to every page and into the browser's history.
let key: string | null = null;

export function takeKeyFromAddress(): void {
  const found = window.location.hash.match(/k=([0-9a-f]+)/)?.[1];
  if (!found) return;
  key = found;
  history.replaceState(null, '', window.location.pathname + window.location.search);
}

// Once: after it is spent there is nothing left to send.
export function pendingKey(): string | null {
  const k = key;
  key = null;
  return k;
}
