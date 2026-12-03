export class UploadImageResponseDto {
  url!: string;
  publicId!: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}
