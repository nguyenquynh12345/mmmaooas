import type { Request, Response, NextFunction, RequestHandler } from 'express';

// Bọc handler async để tự chuyển lỗi sang error middleware.
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

// Lỗi nghiệp vụ có status code.
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
