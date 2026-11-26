/** an answer with a status and a code the clients act on, e.g. 409 {error: 'card-not-full'} */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export function fail(status: number, code: string): never {
  throw new ApiError(status, code);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** an id in the URL that is not a uuid names nothing: 404, not a database error */
export function uuidOr404(id: string, code: string) {
  if (!UUID.test(id)) {
    fail(404, code);
  }
  return id;
}
