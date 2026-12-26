import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountsModule } from './accounts/accounts.module';
import { AuthModule } from './auth/auth.module';
import { CommentsModule } from './comments/comments.module';
import { PrismaModule } from './prisma/prisma.module';
import { StateMachineModule } from './state-machine/state-machine.module';
import { StatisticsModule } from './statistics/statistics.module';
import { TicketsModule } from './tickets/tickets.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    AccountsModule,
    StateMachineModule,
    TicketsModule,
    CommentsModule,
    StatisticsModule,
  ],
})
export class AppModule {}