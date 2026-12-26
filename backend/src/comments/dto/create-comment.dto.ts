import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../common/decorators/trim-string.decorator';

export class CreateCommentDto {
  @ApiProperty({ example: 'Đã kiểm tra xong, nhờ bạn thử đăng nhập lại.' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  content: string;
}