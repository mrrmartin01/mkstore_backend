import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { CATALOGUE_WRITE_ROLES } from '@shared/permissions/roles';
import { UploadImageDto } from './dto/upload-image.dto';
import { UploadImageResponseDto } from './dto/upload-image-response.dto';
import { UploadsService } from './uploads.service';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

@Controller('uploads')
@UseGuards(RolesGuard)
@Roles(...CATALOGUE_WRITE_ROLES)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('image')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_IMAGE_BYTES },
      fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(new BadRequestException('Only image uploads are allowed'), false);
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadImage(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadImageDto,
  ): Promise<UploadImageResponseDto> {
    if (file) {
      return this.uploadsService.uploadFile(file);
    }
    if (dto.url) {
      return this.uploadsService.uploadFromUrl(dto.url);
    }
    throw new BadRequestException('Provide an image file or a url');
  }
}
