import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdminUpdateAccountDto } from '../../src/accounts/dto/admin-update-account.dto';
import { CreateAccountDto } from '../../src/accounts/dto/create-account.dto';
import { LoginDto } from '../../src/auth/login.dto';
import { CreateCommentDto } from '../../src/comments/dto/create-comment.dto';
import { CreateTicketDto } from '../../src/tickets/dto/create-ticket.dto';
import { QueryTicketsDto } from '../../src/tickets/dto/query-tickets.dto';

const check = (cls: new () => object, raw: Record<string, unknown>) =>
  validate(plainToInstance(cls, raw), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

describe('DTO Validation', () => {
  const baseTicket = {
    title: 'a'.repeat(200),
    description: 'b'.repeat(5000),
    category: 'IT',
    suggestedPriority: 'HIGH',
  };

  it('accepts exact max length boundaries (200/5000) and rejects +1', async () => {
    expect(await check(CreateTicketDto, baseTicket)).toHaveLength(0);
    expect(
      await check(CreateTicketDto, { ...baseTicket, title: 'a'.repeat(201) }),
    ).not.toHaveLength(0);
    expect(
      await check(CreateTicketDto, {
        ...baseTicket,
        description: 'b'.repeat(5001),
      }),
    ).not.toHaveLength(0);
  });

  it('trims whitespace and rejects whitespace-only strings', async () => {
    const ticketErrors = await check(CreateTicketDto, {
      ...baseTicket,
      title: '   \t  ',
    });
    expect(ticketErrors.some((e) => e.property === 'title')).toBe(true);

    expect(
      await check(CreateCommentDto, { content: 'c'.repeat(5000) }),
    ).toHaveLength(0);
    expect(
      await check(CreateCommentDto, { content: 'c'.repeat(5001) }),
    ).not.toHaveLength(0);
    expect(await check(CreateCommentDto, { content: '   ' })).not.toHaveLength(
      0,
    );
  });

  it('validates QueryTicketsDto enums, paging bounds, and forbids skip/take', async () => {
    expect(
      await check(QueryTicketsDto, {
        page: '1',
        pageSize: '10',
        status: 'NEW',
      }),
    ).toHaveLength(0);
    expect(await check(QueryTicketsDto, { status: 'INVALID' })).not.toHaveLength(
      0,
    );
    expect(await check(QueryTicketsDto, { category: 'WRONG' })).not.toHaveLength(
      0,
    );
    expect(
      await check(QueryTicketsDto, { effectivePriority: 'URGENT' }),
    ).not.toHaveLength(0);
    expect(await check(QueryTicketsDto, { page: '0' })).not.toHaveLength(0);
    expect(await check(QueryTicketsDto, { pageSize: '101' })).not.toHaveLength(
      0,
    );
    expect(await check(QueryTicketsDto, { skip: '10' })).not.toHaveLength(0);
  });

  it('enforces account DTO boundaries and prevents mass-assignment', async () => {
    const validAccount = {
      username: 'user_new',
      password: 'Password@123',
      fullName: 'Nguyen Van C',
      role: 'USER',
    };
    expect(await check(CreateAccountDto, validAccount)).toHaveLength(0);
    expect(
      await check(CreateAccountDto, { ...validAccount, role: 'ADMIN' }),
    ).not.toHaveLength(0);

    expect(
      await check(AdminUpdateAccountDto, { fullName: '  Ten Moi  ' }),
    ).toHaveLength(0);
    expect(
      await check(AdminUpdateAccountDto, { fullName: null }),
    ).not.toHaveLength(0);
    expect(
      await check(AdminUpdateAccountDto, { role: 'ADMIN' }),
    ).not.toHaveLength(0);
    expect(
      await check(AdminUpdateAccountDto, { username: 'changed' }),
    ).not.toHaveLength(0);
  });

  it('trims username but preserves whitespace in password on LoginDto', async () => {
    const dto = plainToInstance(LoginDto, {
      username: '  admin  ',
      password: ' secret ',
    });
    expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true }))
      .toHaveLength(0);
    expect(dto.username).toBe('admin');
    expect(dto.password).toBe(' secret ');
  });
});