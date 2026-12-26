import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TrimString } from '../../common/decorators/trim-string.decorator';

export class CreateAccountDto {
  @ApiProperty({ example: 'user3' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'username may only contain letters, numbers, dots, underscores, or hyphens',
  })
  username: string;

  @ApiProperty({ example: 'Strong@123' })
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password: string;

  @ApiProperty({ example: 'Nguyen Van C' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @ApiPropertyOptional({ example: 'user3@example.local' })
  @IsOptional()
  @TrimString()
  @IsEmail()
  @MaxLength(100)
  email?: string;

  @ApiProperty({ enum: [Role.USER, Role.STAFF] })
  @IsIn([Role.USER, Role.STAFF])
  role: Role;
}