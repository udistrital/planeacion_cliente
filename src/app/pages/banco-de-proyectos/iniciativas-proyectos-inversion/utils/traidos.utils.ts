import { DatoCampo, Datos, NodoDefinicion } from './iniciativa.models';
import { esCalculoTraido } from './calculados.utils';
import { datosDeSubmodulo, filasAnidadas, filasDeRuta } from './filas.utils';
import { claseDe, ContextoFormulario, formatearNumero, PREFIJO_ORIGEN } from './formulario.utils';

/** Valores que un campo trae de la fila de origen, de otro submódulo o de un grupo que contiene la fila. */

/**
 * Valor de "origen.<campo>" en la fila de origen del espejo o de "<submodulo>.<campo>" en el submódulo
 * actual o en los relacionados.
 */
export function valorTraido(ruta: string, filaOrigen: Datos | null, contexto: ContextoFormulario | null): any {
  if ((ruta || '').startsWith(PREFIJO_ORIGEN)) {
    return filaOrigen ? filaOrigen[ruta.slice(PREFIJO_ORIGEN.length)] : undefined;
  }
  const [submodulo, campo] = (ruta || '').split('.');
  const datos = contexto ? datosDeSubmodulo(submodulo, contexto) : undefined;
  return datos ? datos[campo] : undefined;
}

/**
 * Valor que trae un campo de un espejo (desde) para una de sus filas: además de "origen.<campo>" y
 * "<submodulo>.<campo>" (valorTraido), "<ruta de un grupo>.<campo>" lee la fila de ese grupo que
 * contiene la fila de origen, si su ruta empieza espejo_de (p. ej. el producto de cada actividad de
 * Cadena de valor en el Presupuesto inicial).
 */
export function valorTraidoEnEspejo(dato: DatoCampo, espejoDe: string, filaOrigen: Datos | null, contexto: ContextoFormulario): any {
  const desde = dato.desde || '';
  const grupo = desde.slice(0, desde.lastIndexOf('.'));
  if (desde.startsWith(PREFIJO_ORIGEN) || grupo.split('.').length < 2 || !(espejoDe || '').startsWith(`${grupo}.`)) {
    return valorTraido(desde, filaOrigen, contexto);
  }
  const internas = espejoDe.slice(grupo.length + 1).split('.');
  const contiene = (fila: Datos) => filasAnidadas([fila], internas).some((interna) => interna.id === filaOrigen.id);
  const contenedora = filaOrigen && filasDeRuta(grupo, contexto).find(contiene);
  return contenedora ? contenedora[desde.slice(grupo.length + 1)] : undefined;
}

/** Texto de lo que muestra un calculado con desde (textoDeTraido con valorTraido). */
export function textoTraido(dato: DatoCampo, filaOrigen: Datos | null, contexto: ContextoFormulario): string {
  return textoDeTraido(dato, valorTraido(dato.desde, filaOrigen, contexto), contexto);
}

/**
 * Texto de un valor traído: con catalogo, el nombre del elemento (si el catálogo ya se cargó); los
 * números con separadores; vacío si no hay valor.
 */
export function textoDeTraido(dato: DatoCampo, valor: any, contexto: ContextoFormulario): string {
  if (valor === undefined || valor === null || valor === '') {
    return '';
  }
  if (dato.catalogo) {
    return contexto.nombreEnCatalogo(dato.catalogo, String(valor));
  }
  if (typeof valor === 'number') {
    return isFinite(valor) ? formatearNumero(valor) : '';
  }
  return String(valor);
}

/**
 * Espejo de solo lectura: todos sus campos se traen (calculados con desde), así que no hay nada que
 * escribir y se muestra como un resumen (p. ej. el Presupuesto inicial con lo cargado en Cadena de valor).
 */
export function esEspejoTraido(nodo: NodoDefinicion): boolean {
  const campos = nodo.hijos || [];
  return claseDe(nodo) === 'repetible' && !!nodo.dato.espejo_de && campos.length > 0 && campos.every(esCalculoTraido);
}
