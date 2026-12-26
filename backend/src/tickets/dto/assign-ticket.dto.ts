import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Priority } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

export class AssignTicketDto {
  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(1)
  assigneeId: number;

  @ApiPropertyOptional({ enum: Priority, description: 'Mặc định lấy suggestedPriority' })
  @IsOptional()
  @IsEnum(Priority)
  officialPriority?: Priority;
}