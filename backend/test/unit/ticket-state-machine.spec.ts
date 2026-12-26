import { Role, TicketStatus } from '@prisma/client';
import {
  checkTransition,
  TicketStateMachine,
  TRANSITION_RULES,
  TransitionAction,
} from '../../src/state-machine/ticket-state-machine';

describe('TicketStateMachine / checkTransition', () => {
  const actions: TransitionAction[] = ['ASSIGN', 'ACCEPT', 'RESOLVE', 'CLOSE'];
  const statuses = Object.values(TicketStatus);
  const roles = Object.values(Role);
  const relations = ['CREATOR', 'ASSIGNEE', 'UNRELATED'] as const;

  const creatorId = 10;
  const assigneeId = 20;
  const unrelatedId = 99;

  const actorIdByRelation = {
    CREATOR: creatorId,
    ASSIGNEE: assigneeId,
    UNRELATED: unrelatedId,
  };

  it('covers all 180 (action x status x role x relation) combinations', () => {
    let checked = 0;

    for (const action of actions) {
      const rule = TRANSITION_RULES[action];
      for (const currentStatus of statuses) {
        for (const actorRole of roles) {
          for (const relation of relations) {
            const actual = checkTransition({
              action,
              currentStatus,
              actorId: actorIdByRelation[relation],
              actorRole,
              creatorId,
              assigneeId,
            });

            let expected: 'VALID' | 'FORBIDDEN' | 'INVALID_STATE' = 'VALID';
            if (currentStatus !== rule.from) {
              expected = 'INVALID_STATE';
            } else if (actorRole !== rule.allowedRole) {
              expected = 'FORBIDDEN';
            } else if (rule.relation !== 'ANY' && relation !== rule.relation) {
              expected = 'FORBIDDEN';
            }

            expect(actual).toBe(expected);
            checked++;
          }
        }
      }
    }

    expect(checked).toBe(180);
  });

  it('returns FORBIDDEN when assigneeId is null on ACCEPT/RESOLVE', () => {
    expect(
      checkTransition({
        action: 'ACCEPT',
        currentStatus: TicketStatus.ASSIGNED,
        actorId: assigneeId,
        actorRole: Role.STAFF,
        creatorId,
        assigneeId: null,
      }),
    ).toBe('FORBIDDEN');

    expect(
      checkTransition({
        action: 'RESOLVE',
        currentStatus: TicketStatus.IN_PROGRESS,
        actorId: assigneeId,
        actorRole: Role.STAFF,
        creatorId,
        assigneeId: null,
      }),
    ).toBe('FORBIDDEN');
  });

  it('rejects skipping step, going backward, repeating, and reopening CLOSED', () => {
    expect(
      checkTransition({
        action: 'RESOLVE',
        currentStatus: TicketStatus.NEW,
        actorId: assigneeId,
        actorRole: Role.STAFF,
        creatorId,
        assigneeId,
      }),
    ).toBe('INVALID_STATE');

    expect(
      checkTransition({
        action: 'ASSIGN',
        currentStatus: TicketStatus.CLOSED,
        actorId: 1,
        actorRole: Role.ADMIN,
        creatorId,
        assigneeId,
      }),
    ).toBe('INVALID_STATE');
  });

  it('delegates properly via TicketStateMachine injectable wrapper', () => {
    const fsm = new TicketStateMachine();
    expect(fsm.getRule('CLOSE')).toEqual({
      from: TicketStatus.RESOLVED,
      to: TicketStatus.CLOSED,
      allowedRole: Role.USER,
      relation: 'CREATOR',
    });
    expect(
      fsm.checkTransition({
        action: 'CLOSE',
        currentStatus: TicketStatus.RESOLVED,
        actorId: creatorId,
        actorRole: Role.USER,
        creatorId,
        assigneeId,
      }),
    ).toBe('VALID');
  });
});