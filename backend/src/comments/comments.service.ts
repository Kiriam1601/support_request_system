import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';
import { PUBLIC_ACCOUNT_SELECT } from '../accounts/account.select';
import { AuthUser } from '../auth/auth-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommentDto } from './dto/create-comment.dto';

interface LockedTicketRow {
  id: number;
  status: string;
  creator_id: number;
  assignee_id: number | null;
}

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByTicket(ticketId: number, user: AuthUser) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, creatorId: true, assigneeId: true },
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

    return this.prisma.comment.findMany({
      where: { ticketId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { author: { select: PUBLIC_ACCOUNT_SELECT } },
    });
  }

  async create(ticketId: number, dto: CreateCommentDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      // Khoa dong ticket de dong bo hoa voi PATCH /close chay dong thoi
      const rows = await tx.$queryRaw<LockedTicketRow[]>`
        SELECT "id", "status"::text AS status, "creator_id", "assignee_id"
        FROM "tickets"
        WHERE "id" = ${ticketId}
        FOR UPDATE
      `;
      const ticket = rows[0];
      if (!ticket) {
        throw new NotFoundException('Ticket not found');
      }

      const isParticipant =
        user.role !== Role.ADMIN &&
        (ticket.creator_id === user.id || ticket.assignee_id === user.id);
      if (!isParticipant) {
        throw new ForbiddenException(
          'Only ticket creator or assigned staff can comment',
        );
      }

      if (ticket.status === TicketStatus.CLOSED) {
        throw new ConflictException('Cannot add comments to a closed ticket');
      }

      return tx.comment.create({
        data: {
          ticketId,
          authorId: user.id,
          content: dto.content,
        },
        include: { author: { select: PUBLIC_ACCOUNT_SELECT } },
      });
    });
  }
}