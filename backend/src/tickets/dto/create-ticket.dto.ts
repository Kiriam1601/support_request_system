import { ApiProperty } from '@nestjs/swagger';
import { Priority, TicketCategory } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../common/decorators/trim-string.decorator';

export class CreateTicketDto {
  @ApiProperty({ example: 'Không vào được mạng Wi-Fi phòng H6-302' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'Máy báo xác thực thất bại liên tục từ sáng nay.' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @ApiProperty({ enum: TicketCategory })
  @IsEnum(TicketCategory)
  category: TicketCategory;

  @ApiProperty({ enum: Priority })
  @IsEnum(Priority)
  suggestedPriority: Priority;
}