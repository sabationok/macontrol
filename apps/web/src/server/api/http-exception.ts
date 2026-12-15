export class HttpException<Code extends string = string> extends Error {
  readonly status: number;
  readonly code: Code;
  readonly details?: unknown;

  constructor(status: number, code: Code, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Missing UI data keeps the client's reason field and must never be cached. */
export class UiNotFoundException extends HttpException {
  constructor(reason: string) {
    super(404, 'NOT_FOUND', reason);
  }
}
