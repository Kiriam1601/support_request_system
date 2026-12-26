import { UpdateProfileDto } from './update-profile.dto';

// Khong khai bao username, role hay isActive -> forbidNonWhitelisted se chan voi 400
export class AdminUpdateAccountDto extends UpdateProfileDto {}