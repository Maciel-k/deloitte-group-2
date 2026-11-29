import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FiltersDto } from './filters.dto';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationResponse, TrendResponse } from './trend-envelope';
import { TrendDto } from './trend.dto';
import { TrendService } from './trend.service';

// Subpágina Tendência e qualidade dos dados (#15, PN4).
@ApiTags('indicadores')
@Controller('kpis')
export class TrendController {
  constructor(
    private readonly trend: TrendService,
    private readonly reconciliation: ReconciliationService,
  ) {}

  @Get('trend')
  @ApiOperation({ summary: 'Série mensal, semanal ou diária; totais por dia com atividade, rácios sem normalização; períodos parciais marcados (AC14, AC15, AC42, PN4)' })
  @ApiOkResponse({ type: TrendResponse })
  getTrend(@Query() filters: TrendDto): Promise<TrendResponse> {
    return this.trend.get(filters);
  }

  @Get('reconciliation')
  @ApiOperation({ summary: 'Reconciliação encomendas vs picking: unidades sem picking e unidades em ondas sem picking (AC17, PN4)' })
  @ApiOkResponse({ type: ReconciliationResponse })
  getReconciliation(@Query() filters: FiltersDto): Promise<ReconciliationResponse> {
    return this.reconciliation.get(filters);
  }
}
