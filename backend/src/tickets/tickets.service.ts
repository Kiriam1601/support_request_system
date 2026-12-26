import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Priority, Role, TicketStatus } from '@prisma/client';
import { PUBLIC_ACCOUNT_SELECT } from '../accounts/account.select';
import { AuthUser } from '../auth/auth-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import {
  TicketStateMachine,
  TransitionAction,
} from '../state-machine/ticket-state-machine';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { QueryTicketsDto } from './dto/query-tickets.dto';

const TICKET_LIST_INCLUDE = {
  creator: { select: PUBLIC_ACCOUNT_SELECT },
  assignee: { select: PUBLIC_ACCOUNT_SELECT },
} satisfies Prisma.TicketInclude;

const TICKET_DETAIL_INCLUDE = {
  creator: { select: PUBLIC_ACCOUNT_SELECT },
  assignee: { select: PUBLIC_ACCOUNT_SELECT },
  statusHistories: {
    orderBy: [{ changedAt: 'asc' }, { id: 'asc' }],
    include: { changedBy: { select: PUBLIC_ACCOUNT_SELECT } },
  },
} satisfies Prisma.TicketInclude;

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stateMachine: TicketStateMachine,
  ) {}

  private withEffectivePriority<
    T extends { officialPriority: Priority | null; suggestedPriority: Priority },
  >(ticket: T) {
    return {
      ...ticket,
      effectivePriority: ticket.officialPriority ?? ticket.suggestedPriority,
    };
  }

  async create(dto: CreateTicketDto, user: AuthUser) {
    const ticket = await this.prisma.ticket.create({
      data: {
        title: dto.title,
        description: dto.description,
        category: dto.category,
        suggestedPriority: dto.suggestedPriority,
        status: TicketStatus.NEW,
        officialPriority: null,
        creatorId: user.id,
        assigneeId: null,
      },
      include: TICKET_DETAIL_INCLUDE,
    });
    return this.withEffectivePriority(ticket);
  }

  async findAll(query: QueryTicketsDto, user: AuthUser) {
    const skip = (query.page - 1) * query.pageSize;
    const take = query.pageSize;

    const andConditions: Prisma.TicketWhereInput[] = [];

    // Dua pham vi quyen truc tiep vao WHERE
    if (user.role === Role.USER) {
      andConditions.push({ creatorId: user.id });
    } else if (user.role === Role.STAFF) {
      andConditions.push({ assigneeId: user.id });
    } else if (query.assigneeId !== undefined) {
      // Bo qua assigneeId neu khong phai ADMIN
      andConditions.push({ assigneeId: query.assigneeId });
    }

    if (query.status) {
      andConditions.push({ status: query.status });
    }
    if (query.category) {
      andConditions.push({ category: query.category });
    }
    if (query.effectivePriority) {
      andConditions.push({
        OR: [
          { officialPriority: query.effectivePriority },
          {
            officialPriority: null,
            suggestedPriority: query.effectivePriority,
          },
        ],
      });
    }
    if (query.search && query.search.length > 0) {
      andConditions.push({
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.TicketWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: TICKET_LIST_INCLUDE,
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return {
      data: items.map((item) => this.withEffectivePriority(item)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async findOne(id: number, user: AuthUser) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: TICKET_DETAIL_INCLUDE,
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    const canView =
      user.role === Role.ADMIN ||
      ticket.creatorId === user.id ||
      ticket.assigneeId === user.id;
    if (!canView) {
      throw new ForbiddenException('You do not have access to this ticket');
    }

    return this.withEffectivePriority(ticket);
  }

  assign(id: number, dto: AssignTicketDto, user: AuthUser) {
    return this.transition(id, 'ASSIGN', user, dto);
  }

  accept(id: number, user: AuthUser) {
    return this.transition(id, 'ACCEPT', user);
  }

  resolve(id: number, user: AuthUser) {
    return this.transition(id, 'RESOLVE', user);
  }

  close(id: number, user: AuthUser) {
    return this.transition(id, 'CLOSE', user);
  }

  private transition(
    id: number,
    action: TransitionAction,
    user: AuthUser,
    assignPayload?: AssignTicketDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({ where: { id } });
      if (!ticket) {
        throw new NotFoundException('Ticket not found');
      }

      const check = this.stateMachine.checkTransition({
        action,
        currentStatus: ticket.status,
        actorId: user.id,
        actorRole: user.role,
        creatorId: ticket.creatorId,
        assigneeId: ticket.assigneeId,
      });

      if (check === 'INVALID_STATE') {
        throw new ConflictException('Invalid ticket status transition');
      }
      if (check === 'FORBIDDEN') {
        throw new ForbiddenException('Not allowed to perform this transition');
      }

      const rule = this.stateMachine.getRule(action);
      const data: Prisma.TicketUncheckedUpdateManyInput = { status: rule.to };

      if (action === 'ASSIGN' && assignPayload) {
        const staff = await tx.account.findUnique({
          where: { id: assignPayload.assigneeId },
          select: { id: true, role: true, isActive: true },
        });
        if (!staff || staff.role !== Role.STAFF) {
          throw new BadRequestException(
            'Assignee must be a valid STAFF account',
          );
        }
        if (!staff.isActive) {
          throw new ConflictException(
            'Cannot assign ticket to an inactive STAFF',
          );
        }
        data.assigneeId = staff.id;
        data.officialPriority =
          assignPayload.officialPriority ?? ticket.suggestedPriority;
      }

      const updated = await tx.ticket.updateMany({
        where: { id, status: rule.from },
        data,
      });
      if (updated.count === 0) {
        throw new ConflictException('Ticket state changed concurrently');
      }

      await tx.statusHistory.create({
        data: {
          ticketId: id,
          fromStatus: rule.from,
          toStatus: rule.to,
          changedById: user.id,
        },
      });

      const reloaded = await tx.ticket.findUniqueOrThrow({
        where: { id },
        include: TICKET_DETAIL_INCLUDE,
      });
      return this.withEffectivePriority(reloaded);
    });
  }
}