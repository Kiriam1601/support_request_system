import { Injectable } from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';

export type TransitionAction = 'ASSIGN' | 'ACCEPT' | 'RESOLVE' | 'CLOSE';
export type TransitionResult = 'VALID' | 'FORBIDDEN' | 'INVALID_STATE';

export interface TransitionRule {
  from: TicketStatus;
  to: TicketStatus;
  allowedRole: Role;
  relation: 'ANY' | 'CREATOR' | 'ASSIGNEE';
}

export interface TransitionCheckInput {
  action: TransitionAction;
  currentStatus: TicketStatus;
  actorId: number;
  actorRole: Role;
  creatorId: number;
  assigneeId: number | null;
}

export const TRANSITION_RULES: Record<TransitionAction, TransitionRule> = {
  ASSIGN:  { from: TicketStatus.NEW,         to: TicketStatus.ASSIGNED,    allowedRole: Role.ADMIN, relation: 'ANY' },
  ACCEPT:  { from: TicketStatus.ASSIGNED,    to: TicketStatus.IN_PROGRESS, allowedRole: Role.STAFF, relation: 'ASSIGNEE' },
  RESOLVE: { from: TicketStatus.IN_PROGRESS, to: TicketStatus.RESOLVED,    allowedRole: Role.STAFF, relation: 'ASSIGNEE' },
  CLOSE:   { from: TicketStatus.RESOLVED,    to: TicketStatus.CLOSED,      allowedRole: Role.USER,  relation: 'CREATOR' },
};

export function checkTransition(params: TransitionCheckInput): TransitionResult {
  const rule = TRANSITION_RULES[params.action];

  if (params.currentStatus !== rule.from) {
    return 'INVALID_STATE';
  }
  if (params.actorRole !== rule.allowedRole) {
    return 'FORBIDDEN';
  }
  if (rule.relation === 'CREATOR' && params.actorId !== params.creatorId) {
    return 'FORBIDDEN';
  }
  if (rule.relation === 'ASSIGNEE' && params.actorId !== params.assigneeId) {
    return 'FORBIDDEN';
  }
  return 'VALID';
}

@Injectable()
export class TicketStateMachine {
  getRule(action: TransitionAction): TransitionRule {
    return TRANSITION_RULES[action];
  }

  checkTransition(params: TransitionCheckInput): TransitionResult {
    return checkTransition(params);
  }
}