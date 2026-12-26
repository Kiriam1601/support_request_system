import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { JwtStrategy } from '../../src/auth/jwt.strategy';
import { RolesGuard } from '../../src/auth/roles.guard';
import { PrismaService } from '../../src/prisma/prisma.service';

const makeContext = (user?: { role: Role }): ExecutionContext =>
  ({
    getHandler: () => jest.fn(),
    getClass: () => class Dummy {},
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  it('allows access when no @Roles metadata is attached or empty', () => {
    const reflectorNone = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const reflectorEmpty = {
      getAllAndOverride: jest.fn().mockReturnValue([]),
    } as unknown as Reflector;

    expect(
      new RolesGuard(reflectorNone).canActivate(
        makeContext({ role: Role.USER }),
      ),
    ).toBe(true);
    expect(
      new RolesGuard(reflectorEmpty).canActivate(
        makeContext({ role: Role.USER }),
      ),
    ).toBe(true);
  });

  it('allows matching role and denies non-matching role or missing user', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([Role.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(makeContext({ role: Role.ADMIN }))).toBe(true);
    expect(guard.canActivate(makeContext({ role: Role.STAFF }))).toBe(false);
    expect(guard.canActivate(makeContext(undefined))).toBe(false);
  });
});

describe('JwtStrategy.validate', () => {
  const config = {
    getOrThrow: jest.fn().mockReturnValue('test-secret-key'),
  } as unknown as ConfigService;

  const makePrisma = (record: unknown) =>
    ({
      account: { findUnique: jest.fn().mockResolvedValue(record) },
    }) as unknown as PrismaService;

  it('returns account when active', async () => {
    const active = {
      id: 1,
      username: 'u1',
      fullName: 'U1',
      role: Role.USER,
      isActive: true,
    };
    const strategy = new JwtStrategy(config, makePrisma(active));
    await expect(
      strategy.validate({ sub: 1, role: Role.USER }),
    ).resolves.toEqual(active);
  });

  it('throws UnauthorizedException when payload sub is not a number', async () => {
    const strategy = new JwtStrategy(config, makePrisma(null));
    await expect(
      strategy.validate({
        sub: '1' as unknown as number,
        role: Role.USER,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when inactive or deleted', async () => {
    const inactive = {
      id: 2,
      username: 'u2',
      fullName: 'U2',
      role: Role.USER,
      isActive: false,
    };
    await expect(
      new JwtStrategy(config, makePrisma(inactive)).validate({
        sub: 2,
        role: Role.USER,
      }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      new JwtStrategy(config, makePrisma(null)).validate({
        sub: 99,
        role: Role.USER,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});