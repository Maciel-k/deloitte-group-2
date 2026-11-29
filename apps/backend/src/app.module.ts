import { DynamicModule, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import type { Pool } from 'pg';
import type { AppOptions } from './config';
import { createPool, DB_POOL } from './db';
import { AbcController } from './kpis/abc.controller';
import { AbcService } from './kpis/abc.service';
import { AislePicksService } from './kpis/aisle-picks.service';
import { LocationDetailService } from './kpis/location-detail.service';
import { FilterScopesController } from './kpis/filter-scopes.controller';
import { FilterScopesService } from './kpis/filter-scopes.service';
import { LocationKpisController } from './kpis/location-kpis.controller';
import { MultiAisleWavesService } from './kpis/multi-aisle-waves.service';
import { LevelPicksService } from './kpis/level-picks.service';
import { LocationParetoService } from './kpis/location-pareto.service';
import { NeverPickedService } from './kpis/never-picked.service';
import { ReferenceDispersionService } from './kpis/reference-dispersion.service';
import { OrdersPerWaveController } from './kpis/orders-per-wave.controller';
import { MultiSectorOrdersController } from './kpis/multi-sector-orders.controller';
import { MultiSectorOrdersService } from './kpis/multi-sector-orders.service';
import { OrdersPerWaveService } from './kpis/orders-per-wave.service';
import { SectorShareController } from './kpis/sector-share.controller';
import { SectorShareService } from './kpis/sector-share.service';
import { ReconciliationService } from './kpis/reconciliation.service';
import { TrendController } from './kpis/trend.controller';
import { TrendService } from './kpis/trend.service';
import { UnitsPerOrderController } from './kpis/units-per-order.controller';
import { UnitsPerOrderService } from './kpis/units-per-order.service';

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  static register(options: AppOptions): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        UnitsPerOrderController,
        OrdersPerWaveController,
        FilterScopesController,
        AbcController,
        SectorShareController,
        MultiSectorOrdersController,
        LocationKpisController,
        TrendController,
      ],
      providers: [
        { provide: DB_POOL, useFactory: () => createPool(options) },
        UnitsPerOrderService,
        OrdersPerWaveService,
        FilterScopesService,
        AbcService,
        SectorShareService,
        MultiSectorOrdersService,
        ReferenceDispersionService,
        NeverPickedService,
        LevelPicksService,
        LocationParetoService,
        MultiAisleWavesService,
        AislePicksService,
        LocationDetailService,
        TrendService,
        ReconciliationService,
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
