// Validação de conversão (ADR 0006). Devolve o motivo da rejeição ou null.

const INT = /^\s*\d+\s*$/;

export function isInteger(v) {
  return INT.test(v);
}

/** dd/mm/aaaa hh:mm, com data real do calendário. */
export function isValidDate(v) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return false;
  const [d, mo, y, h, mi] = m.slice(1).map(Number);
  if (h > 23 || mi > 59) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Regra de tamanhos (ADR 0006): vazio; inteiros 1–16; meios tamanhos sem ponto (35–125,
 * terminados em 5); 215–305 (escala não-US); ou decimais com ponto (picking).
 */
export function isClassifiedSize(raw) {
  const v = raw.trim();
  if (v === '') return true;
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n >= 1 && n <= 16) return true;
    if (n % 10 === 5 && n >= 35 && n <= 125) return true;
    return n >= 215 && n <= 305;
  }
  if (/^\d+\.\d+$/.test(v)) {
    const n = Number(v);
    // picking: 3.5, 10.0 e a escala não-US já com ponto (260.0)
    return (n >= 1 && n <= 16) || (n >= 215 && n <= 305);
  }
  return false;
}

const isNumber = (v) => /^\s*-?\d+(\.\d+)?\s*$/.test(v);

/** Cada validador recebe as células por nome. */
const rules = {
  customer_order: (c) => {
    for (const k of ['orderNumber', 'orderToCollect', 'quantity', 'waveNumber']) {
      if (!isInteger(c[k])) return `número não inteiro em ${k}`;
    }
    if (!isValidDate(c.creationDate)) return 'data inválida em creationDate';
    if (!isClassifiedSize(c.size)) return 'tamanho não classificado';
    return null;
  },
  picking_wave: (c) => {
    for (const k of ['waveNumber', 'quantityToPick']) {
      if (!isInteger(c[k])) return `número não inteiro em ${k}`;
    }
    if (!isClassifiedSize(c.size)) return 'tamanho não classificado';
    return null;
  },
  storage_location: (c) => {
    for (const k of ['x', 'y', 'z']) {
      if (!isNumber(c[k])) return `número inválido em ${k}`;
    }
    return null;
  },
};

export function validateRow(rule, cellsByName) {
  const fn = rules[rule];
  return fn ? fn(cellsByName) : null;
}
