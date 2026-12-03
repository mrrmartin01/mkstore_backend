import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '@database/prisma/prisma.service';
import type { UserEntity } from '@modules/users/entities/user.entity';
import { UsersService } from '@modules/users/users.service';
import { UserResponseDto } from '@modules/users/dto/user-response.dto';
import { MailerService } from '@modules/mailer/mailer.service';
import type { RegisterDto } from './dto/register.dto';
import type { ResetPasswordDto } from './dto/reset-password.dto';
import { comparePassword } from '@shared/utils/hash.util';
import type { JwtPayload } from '@shared/types/api-response.types';

export interface AuthTokens {
  accessToken: string;
  user: UserResponseDto;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
  ) {}

  async validateCredentials(email: string, password: string): Promise<UserEntity | null> {
    const user = await this.usersService.findByEmail(email);
    if (!user) return null;

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) return null;

    if (!user.isActive) return null;

    return user;
  }

  login(user: UserEntity): Promise<AuthTokens> {
    return Promise.resolve(this.issueSession(user));
  }

  issueSession(user: UserEntity): AuthTokens {
    return this.issueTokens(user);
  }

  async register(dto: RegisterDto): Promise<AuthTokens> {
    const user = await this.usersService.registerCustomer(dto);
    return this.issueTokens(user);
  }

  async forgotPassword(email: string): Promise<{ ok: true }> {
    const user = await this.usersService.findByEmail(email);
    if (user?.isActive) {
      const raw = randomBytes(32).toString('hex');
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashResetToken(raw),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await this.mailer.sendPasswordReset(user.email, raw);
    }
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashResetToken(dto.token) },
    });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('This reset link is invalid or has expired');
    }

    await this.usersService.setPassword(row.userId, dto.password);
    await this.prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    });
    return { ok: true };
  }

  private issueTokens(user: UserEntity): AuthTokens {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: new UserResponseDto(user),
    };
  }
}

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
