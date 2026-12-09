// Slanje slika (FormData s { uri, name, type }) ide preko XMLHttpRequest.
// Novi fetch u pravoj aplikaciji takve dijelove ne prima ("Unsupported FormDataPart implementation"),
// a XMLHttpRequest ih šalje kao pravu datoteku. Ostali zahtjevi idu kroz obični fetch.
const original = globalThis.fetch;

function xhr(url: string, init: RequestInit): Promise<Response> {
  return new Promise((resolve, reject) => {
    const r = new XMLHttpRequest();
    r.open((init.method || 'POST').toUpperCase(), url);
    const h = new Headers(init.headers || {});
    h.forEach((v, k) => { if (k.toLowerCase() !== 'content-type') r.setRequestHeader(k, v); });
    r.onload = () => resolve(new Response(r.responseText, { status: r.status, headers: { 'Content-Type': r.getResponseHeader('content-type') || 'application/json' } }));
    r.onerror = () => reject(new TypeError('Network request failed'));
    r.ontimeout = () => reject(new TypeError('Network request timed out'));
    r.timeout = 120000;
    r.send(init.body as any);
  });
}

if (original && !(globalThis as any).__posloFormFetch) {
  (globalThis as any).__posloFormFetch = true;
  globalThis.fetch = ((input: any, init?: RequestInit) => {
    if (init?.body instanceof FormData) return xhr(typeof input === 'string' ? input : input.url, init);
    return original(input, init);
  }) as typeof fetch;
}
export {};
