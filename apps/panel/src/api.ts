/** the business panel API (apps/api, /panel/...) - same origin in production, any base in the tests */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const TOKEN_KEY = 'panel:token';

/** a picked file's bytes (FileReader: in every browser) */
const readFile = (file: File) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });

export type Role = 'owner' | 'staff' | 'admin';
export type Session = {
  user: {id: string; email: string; name: string; isAdmin: boolean};
  businesses: {id: string; name: string; role: Role}[];
};

export function createApi(base = '') {
  let token = localStorage.getItem(TOKEN_KEY);
  const setToken = (t: string | null) => {
    token = t;
    if (t) {
      localStorage.setItem(TOKEN_KEY, t);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  };

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body === undefined ? {} : {'content-type': 'application/json'}),
        ...(token ? {authorization: `Bearer ${token}`} : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) {
      return undefined as T;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, data.error ?? 'internal');
    }
    return data as T;
  }

  return {
    get loggedIn() {
      return token !== null;
    },
    async login(email: string, password: string) {
      const session = await call<Session & {token: string}>('POST', '/panel/login', {email, password});
      setToken(session.token);
      return {user: session.user, businesses: session.businesses} as Session;
    },
    async logout() {
      await call('POST', '/panel/logout').catch(() => {});
      setToken(null);
    },
    async me() {
      try {
        return await call<Session>('GET', '/panel/me');
      } catch (e) {
        // the session ended (logged out elsewhere, expired)
        if (e instanceof ApiError && e.status === 401) {
          setToken(null);
          return null;
        }
        throw e;
      }
    },
    /** an address of the API for an <img> */
    url: (path: string) => base + path,
    /** an image of the API that needs the session (the till's QR code): as a data: address */
    async image(path: string) {
      const res = await fetch(base + path, {headers: token ? {authorization: `Bearer ${token}`} : {}});
      if (!res.ok) {
        throw new ApiError(res.status, 'internal');
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return `data:${res.headers.get('content-type') ?? 'image/png'};base64,${btoa(binary)}`;
    },
    /** a file as the body (an image upload) */
    async putFile<T>(path: string, file: File) {
      const res = await fetch(base + path, {
        method: 'PUT',
        // the server tells the image by its bytes - the browser's type may be anything, or none
        headers: {'content-type': 'application/octet-stream', ...(token ? {authorization: `Bearer ${token}`} : {})},
        body: await readFile(file),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(res.status, data.error ?? 'internal');
      }
      return data as T;
    },
    get: <T>(path: string) => call<T>('GET', path),
    post: <T>(path: string, body?: unknown) => call<T>('POST', path, body ?? {}),
    put: <T>(path: string, body: unknown) => call<T>('PUT', path, body),
    del: (path: string) => call<void>('DELETE', path),
  };
}

export type Api = ReturnType<typeof createApi>;

const MESSAGES: Record<string, string> = {
  'bad-credentials': 'Zły e-mail lub hasło',
  'email-taken': 'Ten e-mail jest już zajęty',
  'business-exists': 'Kontrahent o tym identyfikatorze już istnieje',
  'invalid-tax-id': 'Nieprawidłowy NIP',
  'till-exists': 'Kasa o tym identyfikatorze już istnieje',
  'already-voided': 'Ta pieczątka jest już anulowana',
  'not-a-stamp': 'Anulować można tylko pieczątkę',
  'invalid-dates': 'Koniec nie może być przed początkiem',
  'promotion-overlap': 'W tym terminie jest już inna promocja',
  'cannot-remove-self': 'Nie możesz usunąć samego siebie',
  'wrong-password': 'Złe obecne hasło',
  'no-access': 'Brak dostępu do panelu',
  'not-an-image': 'To nie jest obraz PNG ani JPEG',
  'invalid-request': 'Sprawdź pola formularza',
  forbidden: 'Nie masz do tego dostępu',
  unauthorized: 'Sesja wygasła - zaloguj się ponownie',
};

export const errorMessage = (e: unknown) =>
  (e instanceof ApiError && MESSAGES[e.code]) || 'Coś poszło nie tak, spróbuj ponownie';
