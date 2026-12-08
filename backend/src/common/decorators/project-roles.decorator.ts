import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const PROJECT_ROLES_KEY = 'project_roles';

/**
 * Declares which project-level roles are permitted to invoke a route.
 * Global ADMIN users always pass. When omitted on a route guarded by ProjectAccessGuard,
 * any project member (including VIEWER) is permitted.
 */
export const ProjectRoles = (...roles: Role[]) => SetMetadata(PROJECT_ROLES_KEY, roles);

export const PROJECT_READ_ROLES: Role[] = [
  Role.ADMIN,
  Role.LEAD_QA,
  Role.QA_ENGINEER,
  Role.DEVELOPER,
  Role.VIEWER,
];

export const PROJECT_AUTHOR_ROLES: Role[] = [
  Role.ADMIN,
  Role.LEAD_QA,
  Role.QA_ENGINEER,
  Role.DEVELOPER,
];

export const PROJECT_QA_ROLES: Role[] = [
  Role.ADMIN,
  Role.LEAD_QA,
  Role.QA_ENGINEER,
];

export const PROJECT_LEAD_ROLES: Role[] = [
  Role.ADMIN,
  Role.LEAD_QA,
];

export const PROJECT_ADMIN_ROLES: Role[] = [
  Role.ADMIN,
];
