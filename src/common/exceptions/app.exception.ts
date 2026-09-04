import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(message: string, statusCode: HttpStatus = HttpStatus.BAD_REQUEST, errors?: any) {
    super({ message, statusCode, errors }, statusCode);
  }
}

export class ResourceNotFoundException extends AppException {
  constructor(resource: string, identifier?: string | number) {
    const message = identifier ? `${resource} with identifier '${identifier}' not found` : `${resource} not found`;
    super(message, HttpStatus.NOT_FOUND);
  }
}

export class ConflictResourceException extends AppException {
  constructor(message: string) {
    super(message, HttpStatus.CONFLICT);
  }
}

export class UnauthorizedAppException extends AppException {
  constructor(message: string = 'Unauthorized access') {
    super(message, HttpStatus.UNAUTHORIZED);
  }
}

export class ForbiddenAppException extends AppException {
  constructor(message: string = 'Forbidden resource') {
    super(message, HttpStatus.FORBIDDEN);
  }
}
