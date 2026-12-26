import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../common/decorators/trim-string.decorator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  // Khong trim mat khau de giu nguyen ky tu nguoi dung nhap
  @ApiProperty({ example: 'Admin@12345' })
  @IsString()
  @IsNotEmpty()
  password: string;
}