import { DatoCampo, Datos, FilasAdicionales, NodoDefinicion } from './iniciativa.models';
import { ContextoFormulario, PREFIJO_ORIGEN } from './formulario.utils';
import { rutaCampo, rutaEnPlantilla } from './rutas.utils';

/** Filas de las listas: ids, filas de otra ruta, numeración, espejos y opciones de las referencias. */

let contadorIds = 0;

/** Id estable para una fila nueva. Los espejos y referencias dependen de él. */
export function nuevoIdFila(prefijo = 'f'): string {
  contadorIds = (contadorIds + 1) % 1296;
  return `${prefijo}-${Date.now().toString(36)}${contadorIds.toString(36).padStart(2, '0')}`;
}

/** Prefijo legible para los ids de un grupo: "causas_directas" -> "cd". */
export function prefijoDeClave(clave: string): string {
  return clave
    .split('_')
    .filter((parte) => parte.length > 0)
    .map((parte) => parte[0])
    .join('')
    .slice(0, 4) || 'f';
}

export function filasDe(valor: any): Datos[] {
  return Array.isArray(valor) ? valor.filter((fila) => fila && typeof fila === 'object') : [];
}

/** Datos del submódulo actual o de uno relacionado. */
export function datosDeSubmodulo(submodulo: string, contexto: ContextoFormulario): Datos | undefined {
  return submodulo === contexto.claveSubmodulo ? contexto.datosSubmodulo : contexto.relacionadas[submodulo];
}

/** Baja por los grupos anidados: las filas de claves[0] de cada fila, luego las de claves[1] de esas… */
export function filasAnidadas(filas: Datos[], claves: string[]): Datos[] {
  return claves.reduce(
    (actuales, clave) => actuales.reduce((internas, fila) => internas.concat(filasDe(fila && fila[clave])), [] as Datos[]),
    filas,
  );
}

/**
 * Filas de "<submodulo>.<grupo>" en los datos del submódulo actual o de los relacionados.
 * La ruta puede seguir por grupos anidados ("<submodulo>.<grupo>.<subgrupo>"): entonces
 * devuelve, en orden, las filas de <subgrupo> de todas las filas de <grupo>.
 */
export function filasDeRuta(ruta: string, contexto: ContextoFormulario): Datos[] {
  const [submodulo, ...grupos] = (ruta || '').split('.');
  return grupos.length ? filasAnidadas([datosDeSubmodulo(submodulo, contexto) || {}], grupos) : [];
}

/**
 * Números de las filas de una lista con numerar_por, por id: n.m, con n la fila del grupo numerar_por
 * que la contiene y m su consecutivo dentro de ella (en Cadena de valor, 1.3 es la tercera actividad
 * del objetivo específico 1, aunque esté en otro producto). La lista se lee de `ruta` (la de un espejo
 * es su espejo_de: las claves son entonces los ids de origen). Vacío si la lista no tiene numerar_por.
 */
export function numerosDeLista(nodo: NodoDefinicion, ruta: string, contexto: ContextoFormulario): Map<string, string> {
  const numeros = new Map<string, string>();
  const numerarPor = nodo.dato.numerar_por;
  if (!numerarPor) {
    return numeros;
  }
  const [submodulo, ...grupos] = (nodo.dato.espejo_de || rutaCampo(contexto.claveSubmodulo, rutaEnPlantilla(ruta))).split('.');
  const nivel = grupos.indexOf(numerarPor);
  if (nivel < 0) {
    return numeros;
  }
  const contenedoras = filasAnidadas([datosDeSubmodulo(submodulo, contexto) || {}], grupos.slice(0, nivel + 1));
  contenedoras.forEach((contenedora, posicion) =>
    filasAnidadas([contenedora], grupos.slice(nivel + 1)).forEach((fila, consecutivo) =>
      numeros.set(fila.id, `${posicion + 1}.${consecutivo + 1}`),
    ),
  );
  return numeros;
}

/** Número de una fila: el de numerosDeLista (por su origen, si es espejo) o, si no tiene, su posición. */
export function numeroDeFila(nodo: NodoDefinicion, fila: Datos, posicion: number, numeros: Map<string, string>): string {
  return numeros.get(nodo.dato.espejo_de ? fila.origen : fila.id) || String(posicion + 1);
}

/**
 * Deja una fila de espejo por cada fila de origen, en el mismo orden: conserva
 * las existentes, crea las que faltan y descarta las de elementos que ya no existen.
 * Con filas_adicionales, al final quedan las que agregó el usuario (las de su origen).
 */
export function sincronizarEspejo(actuales: Datos[], origen: Datos[], prefijo: string, adicionales?: FilasAdicionales): Datos[] {
  const porOrigen = new Map<string, Datos>();
  for (const fila of actuales) {
    if (fila.origen && !porOrigen.has(fila.origen)) {
      porOrigen.set(fila.origen, fila);
    }
  }
  const agregadas = adicionales ? actuales.filter((fila) => fila.origen === adicionales.origen) : [];
  return origen
    .filter((filaOrigen) => filaOrigen.id)
    .map((filaOrigen) => porOrigen.get(filaOrigen.id) || { id: nuevoIdFila(prefijo), origen: filaOrigen.id })
    .concat(agregadas);
}

/** Si la fila la agregó el usuario en un espejo con filas_adicionales (p. ej. un «Otro: ¿Cuál?»). */
export function esFilaAgregada(nodo: NodoDefinicion, fila: Datos): boolean {
  const adicionales = nodo.dato.filas_adicionales;
  return !!adicionales && !!fila && fila.origen === adicionales.origen;
}

/** Si se puede agregar otra fila de filas_adicionales: sin max, siempre. */
export function cabeOtraAgregada(nodo: NodoDefinicion, filas: Datos[]): boolean {
  const adicionales = nodo.dato.filas_adicionales;
  if (!adicionales) {
    return false;
  }
  return !adicionales.max || (filas || []).filter((fila) => esFilaAgregada(nodo, fila)).length < adicionales.max;
}

export interface OpcionReferencia {
  id: string;
  etiqueta: string;
  /** Texto del campo mostrar_detalle de la fila, si la referencia lo pide; vacío si no. */
  detalle?: string;
}

/**
 * Opciones de un campo referencia: filas de "origen.<grupo>" o de "<submodulo>.<grupo>". Con
 * marcada_en, solo las que tienen marcada esa casilla (igual que el mid).
 */
export function opcionesDeReferencia(dato: DatoCampo, filaOrigen: Datos | null, contexto: ContextoFormulario): OpcionReferencia[] {
  const desde = dato.opciones_desde || '';
  const filas = desde.startsWith(PREFIJO_ORIGEN)
    ? filasDe(filaOrigen && filaOrigen[desde.slice(PREFIJO_ORIGEN.length)])
    : filasDeRuta(desde, contexto);
  return filas
    .map((fila, posicion) => ({ fila, posicion }))
    .filter(({ fila }) => fila.id && (!dato.marcada_en || fila[dato.marcada_en] === true))
    .map(({ fila, posicion }) => ({
      id: fila.id,
      etiqueta: textoDeFila(fila, dato.mostrar, posicion),
      detalle: dato.mostrar_detalle ? String(fila[dato.mostrar_detalle] || '').trim() : '',
    }));
}

export function textoDeFila(fila: Datos, campo: string | undefined, posicion: number): string {
  const texto = campo ? String(fila[campo] || '').trim() : '';
  return texto || `Elemento ${posicion + 1} (sin descripción)`;
}
