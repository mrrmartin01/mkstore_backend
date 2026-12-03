import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { UploadImageResponseDto } from './dto/upload-image-response.dto';

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private configured = false;

  constructor(private readonly config: ConfigService) {
    this.ensureConfigured();
  }

  private ensureConfigured(): boolean {
    const enabled = this.config.get<boolean>('cloudinary.enabled', false);
    if (!enabled) {
      this.configured = false;
      return false;
    }
    if (!this.configured) {
      cloudinary.config({
        cloud_name: this.config.get<string>('cloudinary.cloudName'),
        api_key: this.config.get<string>('cloudinary.apiKey'),
        api_secret: this.config.get<string>('cloudinary.apiSecret'),
        secure: true,
      });
      this.configured = true;
    }
    return true;
  }

  private assertReady(): void {
    if (!this.ensureConfigured()) {
      throw new ServiceUnavailableException(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      );
    }
  }

  private folder(): string {
    return this.config.get<string>('cloudinary.folder', 'mk-store');
  }

  private toDto(result: UploadApiResponse): UploadImageResponseDto {
    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes,
    };
  }

  async uploadFile(file: Express.Multer.File): Promise<UploadImageResponseDto> {
    this.assertReady();
    if (!file?.buffer?.length) {
      throw new BadRequestException('Image file is required');
    }
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Only image uploads are allowed');
    }

    try {
      const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: this.folder(),
            resource_type: 'image',
          },
          (error, uploaded) => {
            if (error || !uploaded) {
              reject(error ?? new Error('Cloudinary upload failed'));
              return;
            }
            resolve(uploaded);
          },
        );
        stream.end(file.buffer);
      });
      this.logger.log(`Uploaded file to Cloudinary as ${result.public_id}`);
      return this.toDto(result);
    } catch (error) {
      this.logger.error('Cloudinary file upload failed', error instanceof Error ? error.stack : undefined);
      throw new BadRequestException('Failed to upload image to Cloudinary');
    }
  }

  async uploadFromUrl(url: string): Promise<UploadImageResponseDto> {
    this.assertReady();
    const trimmed = url?.trim();
    if (!trimmed) {
      throw new BadRequestException('Image URL is required');
    }

    try {
      const result = await cloudinary.uploader.upload(trimmed, {
        folder: this.folder(),
        resource_type: 'image',
      });
      this.logger.log(`Imported URL into Cloudinary as ${result.public_id}`);
      return this.toDto(result);
    } catch (error) {
      this.logger.error('Cloudinary URL import failed', error instanceof Error ? error.stack : undefined);
      throw new BadRequestException('Failed to import image URL into Cloudinary');
    }
  }
}
