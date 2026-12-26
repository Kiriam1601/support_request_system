import { Injectable } from '@nestjs/common';
import { Priority, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface StatusCountRow {
  status: string;
  count: number;
}

export interface PriorityCountRow {
  priority: string;
  count: number;
}

export function normalizeStatistics(
  statusRows: StatusCountRow[],
  priorityRows: PriorityCountRow[],
) {
  const byStatus = Object.values(TicketStatus).reduce(
    (acc, status) => {
      acc[status] = statusRows.find((r) => r.status === status)?.count ?? 0;
      return acc;
    },
    {} as Record<TicketStatus, number>,
  );

  const byEffectivePriority = Object.values(Priority).reduce(
    (acc, priority) => {
      acc[priority] =
        priorityRows.find((r) => r.priority === priority)?.count ?? 0;
      return acc;
    },
    {} as Record<Priority, number>,
  );

  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  return { total, byStatus, byEffectivePriority };
}

@Injectable()
export class StatisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStatistics() {
    const [statusRows, priorityRows] = await Promise.all([
      this.prisma.$queryRaw<StatusCountRow[]>`
        SELECT "status"::text AS status, COUNT(*)::int AS count
        FROM "tickets"
        GROUP BY "status"
      `,
      this.prisma.$queryRaw<PriorityCountRow[]>`
        SELECT COALESCE("official_priority", "suggested_priority")::text AS priority,
               COUNT(*)::int AS count
        FROM "tickets"
        GROUP BY COALESCE("official_priority", "suggested_priority")
      `,
    ]);

    return normalizeStatistics(statusRows, priorityRows);
  }
}