import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    const { status, message, errors } = this.parseException(exception);

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      ...(errors ? { errors } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private parseException(exception: unknown): { status: number; message: string; errors: any } {
    const defaultMessage = 'Internal server error';
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { status, message: res, errors: null };
      }
      if (typeof res === 'object' && res !== null) {
        const obj = res as Record<string, any>;
        return { status, message: obj.message || obj.error || defaultMessage, errors: obj.errors || null };
      }
      return { status, message: defaultMessage, errors: null };
    }

    if (exception instanceof Error) {
      this.logger.error(`Unhandled Exception: ${exception.message}`, exception.stack);
      return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: exception.message, errors: null };
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: defaultMessage, errors: null };
  }
}
