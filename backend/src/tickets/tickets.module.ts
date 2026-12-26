import { Module } from '@nestjs/common';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [StateMachineModule],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}