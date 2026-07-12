import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomInt } from 'crypto';
import { NotificationsService } from '../notifications/notifications.service';
import { hashPassword, verifyPassword } from './password.util';
import { issuePortalToken } from './portal-token.util';
import { PortalRepository } from './portal.repository';

// Student portal authentication (R63–R69). Passwords are scrypt-hashed
// (legacy plaintext comparison was flagged as A5); reset tokens are 5-digit
// single-use codes delivered by email.

// R67 — one generic message for every credential failure.
const ACCESS_DENIED = 'Access denied - Student number or Password is incorrect';
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class PortalAuthService {
  constructor(
    private readonly repo: PortalRepository,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  sessionSecret(): string {
    return this.config.get<string>('PORTAL_SESSION_SECRET', 'dev-portal-secret');
  }

  async login(organizationId: string, studentNumber: string, password: string) {
    const student = await this.repo.findStudentByNumber(organizationId, studentNumber);
    if (!student || !verifyPassword(password, student.portalPinHash)) {
      throw new UnauthorizedException(ACCESS_DENIED);
    }
    return {
      token: issuePortalToken(student.id, student.organizationId, this.sessionSecret()),
      student: {
        id: student.id,
        student_number: student.studentNumber,
        full_name: student.fullName,
        email: student.email,
        phone: student.phone,
        branch: student.primaryBranch?.name ?? null,
      },
    };
  }

  // R68 — current password re-checked, minimum 6 chars, confirmation match.
  async changePassword(
    organizationId: string,
    studentId: string,
    currentPassword: string,
    newPassword: string,
    confirmation: string,
  ) {
    const student = await this.repo.findStudentById(studentId, organizationId);
    if (!student || !verifyPassword(currentPassword, student.portalPinHash)) {
      throw new UnauthorizedException(ACCESS_DENIED);
    }
    this.assertNewPassword(newPassword, confirmation);
    student.portalPinHash = hashPassword(newPassword);
    await this.repo.saveStudent(student);
    return { changed: true };
  }

  // R69 steps 1–5: validate the account has an email, mint a 5-digit token,
  // store its hash, email the code. The response never reveals whether the
  // student number exists.
  async requestPasswordReset(organizationId: string, studentNumber: string) {
    const student = await this.repo.findStudentByNumber(organizationId, studentNumber);
    if (student?.email) {
      const token = String(randomInt(10000, 100000)); // R47: 10000–99999
      await this.repo.saveResetToken({
        organizationId: student.organizationId,
        studentId: student.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      });
      await this.notifications.sendPasswordResetToken({
        to: student.email,
        fullName: student.fullName,
        token,
      });
    }
    return { requested: true };
  }

  // R69 steps 6–9: token must match the latest unused one and be unexpired.
  async confirmPasswordReset(
    organizationId: string,
    studentNumber: string,
    token: string,
    newPassword: string,
    confirmation: string,
  ) {
    const student = await this.repo.findStudentByNumber(organizationId, studentNumber);
    const reset = student
      ? await this.repo.findLatestUnusedToken(student.organizationId, student.id)
      : null;
    if (
      !student ||
      !reset ||
      reset.expiresAt.getTime() < Date.now() ||
      reset.tokenHash !== sha256(token)
    ) {
      throw new UnauthorizedException('Reset code is invalid or has expired');
    }
    this.assertNewPassword(newPassword, confirmation);
    reset.used = true;
    await this.repo.saveToken(reset);
    student.portalPinHash = hashPassword(newPassword);
    await this.repo.saveStudent(student);
    return { reset: true };
  }

  private assertNewPassword(newPassword: string, confirmation: string) {
    if (newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters');
    }
    if (newPassword !== confirmation) {
      throw new BadRequestException('Password confirmation does not match');
    }
  }
}
