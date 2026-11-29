import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

const MESSAGES: Record<number, string> = {
  400: 'Pedido inválido',
  403: 'Origem não permitida',
  404: 'Não encontrado',
};

/**
 * Respostas de erro genéricas (ADR 0010): nunca stack, SQL, nomes de tabelas nem caminhos.
 * O detalhe fica só no registo do servidor.
 */
@Catch()
export class GenericErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erro');

  constructor(private readonly quiet = false) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const statusCode = exception.getStatus();
      res.status(statusCode).json({ statusCode, message: MESSAGES[statusCode] ?? 'Pedido inválido' });
      return;
    }
    if (!this.quiet) this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception));
    res.status(500).json({ statusCode: 500, message: 'Erro interno' });
  }
}
