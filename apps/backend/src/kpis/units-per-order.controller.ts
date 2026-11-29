import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnitsPerOrderResponse } from './envelope';
import { FiltersDto } from './filters.dto';
import { UnitsPerOrderService } from './units-per-order.service';

@ApiTags('indicadores')
@Controller('kpis')
export class UnitsPerOrderController {
  constructor(private readonly service: UnitsPerOrderService) {}

  @Get('units-per-order')
  @ApiOperation({ summary: 'Unidades por pedido: média, mediana e p90 (PN3, perfil do pedido)' })
  @ApiOkResponse({ type: UnitsPerOrderResponse })
  get(@Query() filters: FiltersDto): Promise<UnitsPerOrderResponse> {
    return this.service.get(filters);
  }
}
