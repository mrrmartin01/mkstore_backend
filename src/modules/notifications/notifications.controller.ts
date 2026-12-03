import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import { NotificationsService, type NotificationView } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: RequestUser,
    @Query('limit') limit?: string,
  ): Promise<NotificationView[]> {
    return this.notificationsService.listForUser(user.id, limit ? Number(limit) : 30);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: RequestUser): Promise<{ count: number }> {
    const count = await this.notificationsService.unreadCount(user.id);
    return { count };
  }

  @Patch(':id/read')
  async markRead(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
  ): Promise<NotificationView> {
    const row = await this.notificationsService.markRead(user.id, id);
    if (!row) throw new NotFoundException('Notification not found');
    return row;
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllRead(@CurrentUser() user: RequestUser): Promise<{ updated: number }> {
    const updated = await this.notificationsService.markAllRead(user.id);
    return { updated };
  }
}
