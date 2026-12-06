import { applyDecorators } from '@nestjs/common';
import { ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { apiErrorExample } from './api-error-example';
import {
  AUTHENTICATION_REQUIRED_MESSAGE,
  ROLE_NOT_ALLOWED_MESSAGE,
} from './guards/roles.guard';

// Documents the 401 and 403 that RolesGuard returns for an endpoint with
// @Roles(), using the guard's real messages, e.g.
//   @ApiAuthErrors('/api/v1/economic-activities/{id}', 'EDITOR or ADMIN')
export const ApiAuthErrors = (path: string, roles: string) =>
  applyDecorators(
    ApiUnauthorizedResponse(
      apiErrorExample(
        'No access token, or an invalid or expired one',
        path,
        'UNAUTHORIZED',
        AUTHENTICATION_REQUIRED_MESSAGE,
      ),
    ),
    ApiForbiddenResponse(
      apiErrorExample(
        `Valid token, but the role is not ${roles}`,
        path,
        'FORBIDDEN',
        ROLE_NOT_ALLOWED_MESSAGE,
      ),
    ),
  );
