import { DatoCampo, Datos, NodoDefinicion } from './iniciativa.models';
import { claseDe, ContextoFormulario } from './formulario.utils';

/** Campos calculados (vista previa; el valor definitivo lo calcula el mid) y matrices. */

/** Calculado con operación (p. ej. el déficit): su valor es un número. */
export function esCalculoNumerico(nodo: NodoDefinicion): boolean {
  return claseDe(nodo) === 'calculado' && !!nodo.dato.operacion;
}

/** Calculado que solo muestra un valor de otro submódulo o de la fila de origen (desde). */
export function esCalculoTraido(nodo: NodoDefinicion): boolean {
  return claseDe(nodo) === 'calculado' && !!nodo.dato.desde;
}

/** Calculado de texto fijo: su plantilla no usa campos (p. ej. el sector del Plan Nacional de Desarrollo). */
export function esTextoFijo(nodo: NodoDefinicion): boolean {
  const dato = nodo.dato;
  return claseDe(nodo) === 'calculado' && !dato.desde && !dato.operacion && !dato.editable &&
    !!dato.plantilla && !/\{[a-z0-9_]+\}/.test(dato.plantilla);
}

/** Grupo cuyos campos son todos textos fijos (el Plan Nacional de Desarrollo): no hay nada que diligenciar. */
export function esGrupoFijo(grupo: NodoDefinicion): boolean {
  return claseDe(grupo) === 'grupo' && (grupo.hijos || []).length > 0 && grupo.hijos.every(esTextoFijo);
}

/** Campo cuyo valor es un número: se escribe o se calcula. */
export function esCampoNumerico(nodo: NodoDefinicion): boolean {
  return claseDe(nodo) === 'numeric' || esCalculoNumerico(nodo);
}

/**
 * Vista previa del campo calculado; el valor definitivo lo calcula el servidor. Cada {clave} muestra el
 * valor del hermano o, si es de catálogo, el nombre del elemento. Si el calculado tiene catalogo, el
 * nombre se busca en ese catálogo (p. ej. la unidad de medida del indicador elegido) y, como en el
 * servidor, queda vacío mientras no lo encuentre.
 */
export function calcular(nodo: NodoDefinicion, hermanos: NodoDefinicion[], valores: Datos, contexto: ContextoFormulario): string {
  const texto = (nodo.dato.plantilla || '').replace(/\{([a-z0-9_]+)\}/g, (_, clave: string) => {
    const valor = valores[clave];
    const hermano = hermanos.find((h) => h.dato.clave === clave);
    if (valor === undefined || valor === null || valor === '') {
      return '';
    }
    if (nodo.dato.catalogo) {
      const nombre = contexto.nombreEnCatalogo(nodo.dato.catalogo, String(valor));
      return nombre === String(valor) ? '' : nombre;
    }
    return hermano && hermano.dato.type === 'catalogo'
      ? contexto.nombreEnCatalogo(hermano.dato.catalogo, String(valor))
      : String(valor);
  });
  const limpio = texto.split(/\s+/).filter((parte) => parte).join(' ');
  return nodo.dato.transformar === 'mayusculas' ? limpio.toLocaleUpperCase('es-CO') : limpio;
}

/**
 * Vista previa de un calculado numérico con los valores de sus hermanos, igual que el mid y sin
 * ruido de punto flotante:
 * - 'resta': el primero menos los demás; null si falta alguno.
 * - 'suma': la suma, con los vacíos en 0; null si están todos vacíos.
 * - 'multiplicacion': el producto (p. ej. cantidad × valor unitario); null si falta alguno.
 */
export function calcularNumero(dato: DatoCampo, valores: Datos): number | null {
  const operandos = dato.operandos || [];
  if (!['resta', 'suma', 'multiplicacion'].includes(dato.operacion) || operandos.length < 2) {
    return null;
  }
  const esNumero = (valor: any) => typeof valor === 'number' && isFinite(valor);
  const numeros = operandos.map((clave) => valores && valores[clave]);
  let resultado: number;
  if (dato.operacion !== 'suma') {
    if (!numeros.every(esNumero)) {
      return null;
    }
    resultado = dato.operacion === 'resta'
      ? numeros.slice(1).reduce((resta, valor) => resta - valor, numeros[0])
      : numeros.slice(1).reduce((producto, valor) => producto * valor, numeros[0]);
  } else {
    const presentes = numeros.filter(esNumero);
    if (!presentes.length) {
      return null;
    }
    resultado = presentes.reduce((suma, valor) => suma + valor, 0);
  }
  const escala = Math.pow(10, typeof dato.decimales === 'number' ? dato.decimales : 9);
  return Math.round(resultado * escala) / escala;
}

/** Asegura la forma { fila: { columna: valor } } de una matriz. */
export function asegurarMatriz(dato: DatoCampo, valor: any): Datos {
  const matriz: Datos = valor && typeof valor === 'object' ? valor : {};
  for (const fila of dato.filas || []) {
    matriz[fila.clave] = matriz[fila.clave] && typeof matriz[fila.clave] === 'object' ? matriz[fila.clave] : {};
  }
  return matriz;
}

export function columnasDe(dato: DatoCampo): string[] {
  return (dato.grupos_columnas || []).reduce((todas, grupo) => todas.concat(grupo.columnas.map((c) => c.clave)), [] as string[]);
}

export function totalFila(matriz: Datos, fila: string, columnas: string[]): number {
  return columnas.reduce((suma, columna) => suma + numero(matriz[fila] && matriz[fila][columna]), 0);
}

export function totalColumna(matriz: Datos, filas: string[], columna: string): number {
  return filas.reduce((suma, fila) => suma + numero(matriz[fila] && matriz[fila][columna]), 0);
}

function numero(valor: any): number {
  return typeof valor === 'number' && isFinite(valor) ? valor : 0;
}
