import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role, TicketStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_ACCOUNT_SELECT } from './account.select';
import { AdminUpdateAccountDto } from './dto/admin-update-account.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private getBcryptRounds(): number {
    return Number(this.configService.get<string>('BCRYPT_ROUNDS') ?? '10');
  }

  async getMe(userId: number) {
    const account = await this.prisma.account.findUnique({
      where: { id: userId },
      select: PUBLIC_ACCOUNT_SELECT,
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }
    return account;
  }

  async updateMe(userId: number, dto: UpdateProfileDto) {
    return this.prisma.account.update({
      where: { id: userId },
      data: dto,
      select: PUBLIC_ACCOUNT_SELECT,
    });
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const account = await this.prisma.account.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }

    const matched = await bcrypt.compare(
      dto.currentPassword,
      account.passwordHash,
    );
    if (!matched) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must differ from current password',
      );
    }

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      this.getBcryptRounds(),
    );
    await this.prisma.account.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Password updated successfully' };
  }

  async findActiveStaff() {
    return this.prisma.account.findMany({
      where: { role: Role.STAFF, isActive: true },
      select: PUBLIC_ACCOUNT_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  async findAll() {
    return this.prisma.account.findMany({
      select: PUBLIC_ACCOUNT_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  async create(dto: CreateAccountDto) {
    const passwordHash = await bcrypt.hash(dto.password, this.getBcryptRounds());
    return this.prisma.account.create({
      data: {
        username: dto.username,
        passwordHash,
        fullName: dto.fullName,
        email: dto.email,
        role: dto.role,
        isActive: true,
      },
      select: PUBLIC_ACCOUNT_SELECT,
    });
  }

  async updateByAdmin(id: number, dto: AdminUpdateAccountDto) {
    const target = await this.prisma.account.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new NotFoundException('Account not found');
    }
    if (target.role === Role.ADMIN) {
      throw new ForbiddenException('Cannot modify ADMIN accounts');
    }

    return this.prisma.account.update({
      where: { id },
      data: dto,
      select: PUBLIC_ACCOUNT_SELECT,
    });
  }

  async deactivate(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.account.findUnique({
        where: { id },
        select: { id: true, role: true, isActive: true },
      });
      if (!target) {
        throw new NotFoundException('Account not found');
      }
      if (target.role === Role.ADMIN) {
        throw new ForbiddenException('Cannot deactivate ADMIN accounts');
      }

      const openTicketCount = await tx.ticket.count({
        where: {
          status: { not: TicketStatus.CLOSED },
          OR: [{ creatorId: id }, { assigneeId: id }],
        },
      });
      if (openTicketCount > 0) {
        throw new ConflictException(
          'Cannot deactivate account with unclosed tickets',
        );
      }

      return tx.account.update({
        where: { id },
        data: { isActive: false },
        select: PUBLIC_ACCOUNT_SELECT,
      });
    });
  }
}