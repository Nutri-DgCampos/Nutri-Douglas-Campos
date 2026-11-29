// Tipos mínimos do fontkit (dependência do @react-pdf/renderer), usado para
// medir texto nas etiquetas da Tabela Nutricional.
declare module "fontkit" {
  export type Glifos = { advanceWidth: number };
  export type Glifo = { bbox: { minY: number; maxY: number; minX: number; maxX: number }; advanceWidth: number };
  export type FonteDoFontkit = {
    unitsPerEm: number;
    capHeight?: number;
    glyphForCodePoint(codigo: number): Glifo;
    layout(texto: string): Glifos;
  };
  export function openSync(caminho: string): FonteDoFontkit;
}
