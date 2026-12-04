import { coerceBooleanProperty } from '@angular/cdk/coercion';
import { DatoCampo, Datos, NodoDefinicion } from './iniciativa.models';
import { valorTraido } from './traidos.utils';

/** Reglas de un campo con los valores de su fila: si aplica, si se exige y cómo se marca una casilla. */

/**
 * Si el campo aplica con los valores de su nivel: sin solo_si, siempre; con solo_si, si el hermano
 * vale el valor o, si es una lista (catálogo multiple), lo incluye; con distinto, si no. Igual que
 * el mid, que no exige ni guarda lo que no aplica.
 */
export function esVisible(nodo: NodoDefinicion, hermanos: Datos): boolean {
  const condicion = nodo.dato.solo_si;
  if (!condicion) {
    return true;
  }
  const valor = hermanos && hermanos[condicion.campo];
  const coincide = Array.isArray(valor) ? valor.includes(condicion.valor) : valor === condicion.valor;
  return coincide !== !!condicion.distinto;
}

/**
 * Si el campo se exige: required o, con obligatorio_si "origen.<campo>", si ese campo de la fila de
 * origen tiene valor (un número distinto de 0, un texto…), igual que el mid.
 */
export function esExigido(dato: DatoCampo, filaOrigen: Datos | null): boolean {
  if (!dato.obligatorio_si) {
    // La plantilla trae required como texto ("true"/"false") o booleano.
    return coerceBooleanProperty(dato.required);
  }
  const valor = valorTraido(dato.obligatorio_si, filaOrigen, null);
  return typeof valor === 'number' ? isFinite(valor) && valor !== 0 : tieneValor(valor);
}

/**
 * Marca o desmarca una casilla de una fila. Si es única en su lista, marcarla desmarca la de las
 * demás filas (p. ej. solo una alternativa pasa al módulo de Preparación).
 */
export function marcarCasilla(filas: Datos[], fila: Datos, dato: DatoCampo, marcada: boolean): void {
  if (marcada && dato.unica) {
    for (const otra of filas || []) {
      if (otra !== fila && otra[dato.clave] === true) {
        otra[dato.clave] = false;
      }
    }
  }
  fila[dato.clave] = marcada;
}

/** Si el valor cuenta como diligenciado: texto no vacío, número finito, lista con elementos u objeto. */
export function tieneValor(valor: any): boolean {
  if (valor === undefined || valor === null) {
    return false;
  }
  if (typeof valor === 'string') {
    return valor.trim() !== '';
  }
  if (typeof valor === 'number') {
    return isFinite(valor);
  }
  return Array.isArray(valor) ? valor.length > 0 : true;
}
