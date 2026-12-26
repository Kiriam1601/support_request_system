import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { QueryTicketsDto } from './dto/query-tickets.dto';
import { TicketsService } from './tickets.service';

@ApiTags('Tickets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Roles(Role.USER)
  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu hỗ trợ mới ở trạng thái NEW (USER)' })
  create(@Body() dto: CreateTicketDto, @CurrentUser() user: AuthUser) {
    return this.ticketsService.create(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách yêu cầu có phân trang, lọc và tìm kiếm' })
  findAll(@Query() query: QueryTicketsDto, @CurrentUser() user: AuthUser) {
    return this.ticketsService.findAll(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết yêu cầu kèm lịch sử chuyển trạng thái' })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.findOne(id, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/assign')
  @ApiOperation({ summary: 'Phân công yêu cầu: NEW -> ASSIGNED (ADMIN)' })
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.assign(id, dto, user);
  }

  @Roles(Role.STAFF)
  @Patch(':id/accept')
  @ApiOperation({ summary: 'Nhận xử lý: ASSIGNED -> IN_PROGRESS (STAFF được giao)' })
  accept(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.accept(id, user);
  }

  @Roles(Role.STAFF)
  @Patch(':id/resolve')
  @ApiOperation({ summary: 'Báo hoàn thành: IN_PROGRESS -> RESOLVED (STAFF được giao)' })
  resolve(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.resolve(id, user);
  }

  @Roles(Role.USER)
  @Patch(':id/close')
  @ApiOperation({ summary: 'Đóng yêu cầu: RESOLVED -> CLOSED (USER người tạo)' })
  close(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.close(id, user);
  }
}