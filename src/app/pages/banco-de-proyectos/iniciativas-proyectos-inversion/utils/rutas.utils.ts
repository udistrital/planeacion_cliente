import { ErrorCampo } from './iniciativa.models';

/** Rutas de los campos, con el mismo formato que el mid: "a.b", "grupo[id].campo". */

export function rutaCampo(base: string, clave: string): string {
  return base ? `${base}.${clave}` : clave;
}

export function rutaFila(rutaGrupo: string, id: string): string {
  return `${rutaGrupo}[${id}]`;
}

/** Ruta de un campo en la plantilla, sin los ids de fila: "otros_anexos[oa-1].archivo" -> "otros_anexos.archivo". */
export function rutaEnPlantilla(ruta: string): string {
  return (ruta || '').replace(/\[[^\]]*\]/g, '');
}

/** Agrupa los errores por ruta. */
export function indexarPorRuta(errores: ErrorCampo[]): { [ruta: string]: string[] } {
  const indice: { [ruta: string]: string[] } = {};
  for (const error of errores || []) {
    const ruta = error.ruta || '';
    (indice[ruta] = indice[ruta] || []).push(error.mensaje);
  }
  return indice;
}
