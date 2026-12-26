import { PrismaService } from '../../src/prisma/prisma.service';
import {
  normalizeStatistics,
  StatisticsService,
} from '../../src/statistics/statistics.service';

describe('StatisticsService / normalizeStatistics', () => {
  it('fills missing statuses and priorities with 0 when DB is empty', () => {
    expect(normalizeStatistics([], [])).toEqual({
      total: 0,
      byStatus: { NEW: 0, ASSIGNED: 0, IN_PROGRESS: 0, RESOLVED: 0, CLOSED: 0 },
      byEffectivePriority: { LOW: 0, MEDIUM: 0, HIGH: 0 },
    });
  });

  it('aggregates partial counts accurately', () => {
    const result = normalizeStatistics(
      [
        { status: 'NEW', count: 3 },
        { status: 'CLOSED', count: 2 },
      ],
      [
        { priority: 'HIGH', count: 4 },
        { priority: 'LOW', count: 1 },
      ],
    );
    expect(result.total).toBe(5);
    expect(result.byStatus.NEW).toBe(3);
    expect(result.byStatus.IN_PROGRESS).toBe(0);
    expect(result.byEffectivePriority.MEDIUM).toBe(0);
  });

  it('calls $queryRaw and returns normalized statistics', async () => {
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce([{ status: 'ASSIGNED', count: 2 }])
      .mockResolvedValueOnce([{ priority: 'MEDIUM', count: 2 }]);
    const service = new StatisticsService({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    const result = await service.getStatistics();
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      total: 2,
      byStatus: { NEW: 0, ASSIGNED: 2, IN_PROGRESS: 0, RESOLVED: 0, CLOSED: 0 },
      byEffectivePriority: { LOW: 0, MEDIUM: 2, HIGH: 0 },
    });
  });
});