import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, Matches } from 'class-validator';
import { FiltersDto } from './filters.dto';

/** Filtros globais mais o nível e a janela do drill-down (mês → semana → dia). */
export class TrendDto extends FiltersDto {
  @ApiPropertyOptional({ enum: ['month', 'week', 'day'], default: 'month', description: 'Nível da série' })
  @IsOptional()
  @IsIn(['month', 'week', 'day'])
  level?: 'month' | 'week' | 'day';

  @ApiPropertyOptional({ description: 'Início da janela do drill-down (o mês ou a semana escolhidos), AAAA-MM-DD', example: '2023-02-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  periodFrom?: string;

  @ApiPropertyOptional({ description: 'Fim da janela do drill-down, AAAA-MM-DD', example: '2023-02-28' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  periodTo?: string;
}
