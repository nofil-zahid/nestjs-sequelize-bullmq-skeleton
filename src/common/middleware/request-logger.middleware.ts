import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('RequestLogger');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') || '';
    const now = Date.now();

    res.on('finish', () => {
      const { statusCode } = res;
      const duration = Date.now() - now;
      this.logger.log(`[${method}] ${originalUrl} -> ${statusCode} [${duration}ms] - ${ip} ${userAgent}`);
    });

    next();
  }
}
