import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrdersPerWaveResponse } from './envelope';
import { FiltersDto } from './filters.dto';
import { OrdersPerWaveService } from './orders-per-wave.service';

@ApiTags('indicadores')
@Controller('kpis')
export class OrdersPerWaveController {
  constructor(private readonly service: OrdersPerWaveService) {}

  @Get('orders-per-wave')
  @ApiOperation({ summary: 'Pedidos por onda: média de pedidos distintos por onda, % de pedidos partidos e distribuição (KPI 3, PN1)' })
  @ApiOkResponse({ type: OrdersPerWaveResponse })
  get(@Query() filters: FiltersDto): Promise<OrdersPerWaveResponse> {
    return this.service.get(filters);
  }
}
