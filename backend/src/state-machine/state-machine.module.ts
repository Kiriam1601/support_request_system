import { Module } from '@nestjs/common';
import { TicketStateMachine } from './ticket-state-machine';

@Module({
  providers: [TicketStateMachine],
  exports: [TicketStateMachine],
})
export class StateMachineModule {}