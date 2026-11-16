// The error a request handler throws: its status and message become the answer.
export class HttpError extends Error {
  // `extra` goes into the JSON answer next to `error` (e.g. the fields that conflicted).
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message) }
}
