import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AccountsService } from './accounts.service';
import { AdminUpdateAccountDto } from './dto/admin-update-account.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiTags('Accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  // --- Static routes MUST precede :id routes ---
  @Get('me')
  @ApiOperation({ summary: 'Xem thông tin tài khoản hiện tại' })
  getMe(@CurrentUser() user: AuthUser) {
    return this.accountsService.getMe(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Cập nhật hồ sơ cá nhân' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.accountsService.updateMe(user.id, dto);
  }

  @Patch('me/password')
  @ApiOperation({ summary: 'Đổi mật khẩu cá nhân' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.accountsService.changePassword(user.id, dto);
  }

  @Roles(Role.ADMIN)
  @Get('active-staff')
  @ApiOperation({ summary: 'Danh sách STAFF đang hoạt động (ADMIN)' })
  findActiveStaff() {
    return this.accountsService.findActiveStaff();
  }

  // --- Collection routes ---
  @Roles(Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'Danh sách toàn bộ tài khoản (ADMIN)' })
  findAll() {
    return this.accountsService.findAll();
  }

  @Roles(Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Tạo tài khoản USER hoặc STAFF (ADMIN)' })
  create(@Body() dto: CreateAccountDto) {
    return this.accountsService.create(dto);
  }

  // --- Dynamic :id routes ---
  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật tài khoản USER/STAFF (ADMIN)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminUpdateAccountDto,
  ) {
    return this.accountsService.updateByAdmin(id, dto);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'Vô hiệu hóa tài khoản USER/STAFF (ADMIN)' })
  deactivate(@Param('id', ParseIntPipe) id: number) {
    return this.accountsService.deactivate(id);
  }
}