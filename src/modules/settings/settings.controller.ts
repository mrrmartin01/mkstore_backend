import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Public } from '@core/decorators/public.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { Role } from '@prisma/client';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService, type StoreSettingsView } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Public()
  @Get()
  async get(): Promise<StoreSettingsView> {
    return this.settingsService.get();
  }

  @Patch()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async update(@Body() dto: UpdateSettingsDto): Promise<StoreSettingsView> {
    return this.settingsService.update(dto);
  }
}
