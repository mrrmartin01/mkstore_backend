import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { REPORT_ROLES } from '@shared/permissions/roles';
import { SalesQueryDto } from './dto/sales-query.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(RolesGuard)
@Roles(...REPORT_ROLES)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  overview() {
    return this.reportsService.overview();
  }

  @Get('sales')
  sales(@Query() query: SalesQueryDto) {
    return this.reportsService.sales(query.period ?? 'daily');
  }

  @Get('stock')
  stock() {
    return this.reportsService.stock();
  }

  @Get('customers')
  customers() {
    return this.reportsService.customers();
  }
}
