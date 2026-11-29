// Parser CSV mínimo e sem dependências. Aceita BOM, fins de linha CRLF/LF/CR isolado
// e células entre aspas (com o separador lá dentro). Não altera nenhum valor: o padding fica.

/**
 * @param {string} text conteúdo do ficheiro
 * @param {string} delimiter ';' ou ','
 * @returns {{ lineNo: number, cells: string[], raw: string }[]}
 *   um registo por linha física lógica; lineNo é 1-based e o cabeçalho é a linha 1.
 *   `raw` é o texto original do registo (sem o fim de linha).
 */
export function parseCsv(text, delimiter) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const records = [];
  let cells = [];
  let cell = '';
  let inQuotes = false;
  let start = 0;
  let lineNo = 1; // linha física atual
  let startLine = 1; // linha física onde o registo atual começou
  const n = text.length;

  const endRecord = (end) => {
    cells.push(cell);
    records.push({ lineNo: startLine, cells, raw: text.slice(start, end) });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < n; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n' || (ch === '\r' && text[i + 1] !== '\n')) lineNo++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      endRecord(i);
      if (ch === '\r' && text[i + 1] === '\n') i++;
      start = i + 1;
      lineNo++;
      startLine = lineNo;
    } else {
      cell += ch;
    }
  }
  if (start < n) endRecord(n);
  // Só as linhas vazias do fim do ficheiro se ignoram; as do meio ficam como registos
  // (de 1 célula vazia) e são rejeitadas pelo n.º de colunas, para nada se perder em silêncio.
  while (records.length > 1 && records.at(-1).raw === '') records.pop();
  return records;
}
