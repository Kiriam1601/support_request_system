import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { TrimString } from '../../common/decorators/trim-string.decorator';

export class UpdateProfileDto {
  // Dung ValidateIf thay vi IsOptional de chan gia tri null cho cot NOT NULL
  @ApiPropertyOptional({ example: 'Nguyen Van A Updated' })
  @ValidateIf((_, value) => value !== undefined)
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: 'updated@example.local', nullable: true })
  @IsOptional()
  @TrimString()
  @IsEmail()
  @MaxLength(100)
  email?: string | null;
}