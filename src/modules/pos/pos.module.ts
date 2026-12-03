import { Module } from '@nestjs/common';
import { SettingsModule } from '@modules/settings/settings.module';
import { PromotionsModule } from '@modules/promotions/promotions.module';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';

@Module({
  imports: [SettingsModule, PromotionsModule],
  controllers: [PosController],
  providers: [PosService],
})
export class PosModule {}
