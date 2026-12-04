import { NodoDefinicion } from './iniciativa.models';
import { esCalculoNumerico, esCalculoTraido } from './calculados.utils';
import { CAMPO_ORIGEN, claseDe, ClaseNodo, ContextoFormulario, PREFIJO_ORIGEN } from './formulario.utils';

/**
 * Cómo se dibuja una lista o un grupo: en tabla, en subfilas, con desglose, como tabla de
 * documentos o como árbol de catálogos encadenados. Null cuando la forma no aplica.
 */

/** Cómo se reparte una lista en una tabla: una columna por campo. */
export interface EstructuraTabla {
  /** Campos del primer nivel, en orden de columna. */
  campos: NodoDefinicion[];
  /** Lista interna (segundo nivel) o null si no tiene. */
  interna: NodoDefinicion | null;
  /** Campos de la lista interna, en las mismas columnas. */
  camposInternos: NodoDefinicion[];
  /**
   * En un espejo, el campo que solo aplica a una fila de origen (solo_si sobre "origen"): no tiene
   * columna, se escribe en la celda del elemento de origen de esa fila (p. ej. el «¿Cuál?» de «Otro»).
   */
  campoEnOrigen?: NodoDefinicion | null;
  /**
   * En un espejo con columna_codigo.campo: el campo en el que las filas agregadas escriben su código
   * (solo_si sobre su origen). No tiene columna propia: va en la columna del código.
   */
  campoCodigo?: NodoDefinicion | null;
}

/**
 * Tipos de campo que se editan dentro de una celda de tabla (además del calculado numérico, que solo
 * se muestra). La referencia, como lista de selección (p. ej. el objetivo específico de un impacto),
 * y el catálogo multiple, como lista con casillas; cabeEnCelda deja fuera algunas referencias.
 */
const TIPOS_EN_CELDA: ClaseNodo[] = ['input', 'numeric', 'catalogo', 'casilla', 'referencia'];

/**
 * Estructura de tabla de una lista, o null si no cabe en una: solo campos que se editan en una
 * celda (texto, número, catálogo, casilla, referencia o calculado numérico) y, como mucho, una lista
 * interna con campos de ese tipo. Un espejo cabe solo si no tiene lista interna; la interna no puede ser espejo.
 */
export function estructuraDeTabla(nodo: NodoDefinicion): EstructuraTabla | null {
  const hijos = nodo.hijos || [];
  const campos = hijos.filter(cabeEnCelda);
  const internas = hijos.filter((hijo) => claseDe(hijo) === 'repetible');
  const interna = internas[0] || null;
  const hijosInternos = interna ? interna.hijos || [] : [];
  const camposInternos = hijosInternos.filter(cabeEnCelda);
  const enOrigen = nodo.dato.espejo_de
    ? hijos.filter((hijo) => hijo.dato.solo_si && hijo.dato.solo_si.campo === CAMPO_ORIGEN && claseDe(hijo) === 'input')
    : [];
  const claveCodigo = nodo.dato.columna_codigo && nodo.dato.columna_codigo.campo;
  const campoCodigo = (claveCodigo && enOrigen.find((hijo) => hijo.dato.clave === claveCodigo)) || null;
  const enNombre = enOrigen.filter((hijo) => hijo !== campoCodigo);
  const campoEnOrigen = enNombre.length === 1 ? enNombre[0] : null;
  const valida =
    claseDe(nodo) === 'repetible' &&
    !(nodo.dato.espejo_de && interna) &&
    campos.length > 0 &&
    internas.length <= 1 &&
    campos.length + internas.length + (campoEnOrigen ? 1 : 0) + (campoCodigo ? 1 : 0) === hijos.length &&
    (!interna || (!interna.dato.espejo_de && camposInternos.length > 0 && camposInternos.length === hijosInternos.length));
  return valida ? { campos, interna, camposInternos, campoEnOrigen, campoCodigo } : null;
}

/**
 * Si una lista se dibuja como tabla. Las que caben en una tabla sin lista interna van siempre
 * en tabla, en cualquier nivel. Las que tienen lista interna (tabla jerárquica) solo cuando el
 * submódulo lo pide en LISTAS_EN_TABLA y están en el nivel superior; si no, van en recuadros.
 */
export function seMuestraEnTabla(nodo: NodoDefinicion, contexto: ContextoFormulario, enNivelSuperior: boolean): boolean {
  const estructura = estructuraDeTabla(nodo);
  return !!estructura && (!estructura.interna || (enNivelSuperior && contexto.listasEnTabla.includes(nodo.dato.clave)));
}

/**
 * No caben en una celda la referencia multiple, la referencia a la fila marcada (se muestra traída),
 * la de "origen.*" (sus opciones salen de la fila de origen, que la tabla no tiene) ni los campos con
 * solo_si: la lista va en recuadros. El catálogo multiple sí: la celda lo despliega con casillas
 * (p. ej. las sedes de un resultado esperado).
 */
function cabeEnCelda(nodo: NodoDefinicion): boolean {
  const referencia = claseDe(nodo) === 'referencia';
  const referenciaQueNoCabe =
    referencia && (!!nodo.dato.multiple || !!nodo.dato.marcada_en || (nodo.dato.opciones_desde || '').startsWith(PREFIJO_ORIGEN));
  const enCelda = TIPOS_EN_CELDA.includes(claseDe(nodo)) && !referenciaQueNoCabe;
  return (enCelda || esCalculoNumerico(nodo) || esCalculoTraido(nodo)) && !nodo.dato.solo_si;
}

/** Columna de una tabla de subfilas: los campos con esa clave en las subfilas que la tienen. */
export interface ColumnaSubfilas {
  clave: string;
  /** Nombre del primer campo con esa clave (p. ej. «Año 0»). */
  nombre: string;
  /** Descripciones de los campos de la columna, para la ayuda del encabezado. */
  ayuda: string;
}

/** Espejo cuyas filas se dibujan en varias subfilas, una por grupo, con las columnas de todas. */
export interface EstructuraSubfilas {
  subfilas: NodoDefinicion[];
  columnas: ColumnaSubfilas[];
}

/**
 * Estructura de un espejo cuyos hijos son todos grupos con campos que caben en una celda, o null
 * si no lo es. Cada fila se dibuja en una subfila por grupo, y las columnas son las claves de los
 * campos en orden de aparición: en el Cronograma, la programación física (Año 0 a 4) y la financiera
 * (Año 0 a 4 y el valor total) de cada actividad. La subfila que no tiene una columna dice N/A.
 */
export function estructuraDeSubfilas(nodo: NodoDefinicion): EstructuraSubfilas | null {
  const subfilas = nodo.hijos || [];
  const grupoEnCeldas = (grupo: NodoDefinicion) =>
    claseDe(grupo) === 'grupo' && !grupo.dato.solo_si && (grupo.hijos || []).length > 0 && grupo.hijos.every(cabeEnCelda);
  const valida = claseDe(nodo) === 'repetible' && !!nodo.dato.espejo_de && subfilas.length > 0 && subfilas.every(grupoEnCeldas);
  if (!valida) {
    return null;
  }
  const campos = subfilas.reduce((todos, grupo) => todos.concat(grupo.hijos), [] as NodoDefinicion[]);
  const claves = Array.from(new Set(campos.map((campo) => campo.dato.clave)));
  const columnas = claves.map((clave) => {
    const deLaColumna = campos.filter((campo) => campo.dato.clave === clave);
    const ayudas = deLaColumna.map((campo) => campo.descripcion).filter((descripcion) => !!descripcion);
    return { clave, nombre: deLaColumna[0].nombre, ayuda: Array.from(new Set(ayudas)).join(' / ') };
  });
  return { subfilas, columnas };
}

/** Espejo con desglose: sus campos en columnas y una lista interna (espejo) que aplica solo a algunas filas. */
export interface EstructuraDesglose {
  campos: NodoDefinicion[];
  desglose: NodoDefinicion;
  /**
   * Campo de texto que solo aplica a un origen (solo_si sobre "origen", sin distinto): no tiene
   * columna, se escribe en la celda del elemento (el «¿Cuál?» de los otros trazadores presupuestales).
   */
  campoEnOrigen: NodoDefinicion | null;
}

/**
 * Estructura de un espejo con desglose, o null si no lo es: sus campos caben en una celda (pueden
 * tener solo_si) y tiene una sola lista interna, espejo, con solo_si y con campos que caben en una
 * celda. En las filas a las que aplica el desglose, las columnas de los campos que no aplican se
 * parten en una subfila por elemento del desglose: la primera muestra el elemento y las demás el
 * campo del desglose con la misma clave. En Trazadores presupuestales, Grupos Étnicos lleva una
 * subfila por comunidad (Discriminado = la comunidad, con su número de beneficiarios).
 */
export function estructuraDeDesglose(nodo: NodoDefinicion): EstructuraDesglose | null {
  const hijos = nodo.hijos || [];
  const listas = hijos.filter((hijo) => claseDe(hijo) === 'repetible');
  const enOrigen = hijos.filter(
    (hijo) => claseDe(hijo) === 'input' && hijo.dato.solo_si && hijo.dato.solo_si.campo === CAMPO_ORIGEN && !hijo.dato.solo_si.distinto,
  );
  const campoEnOrigen = enOrigen.length === 1 ? enOrigen[0] : null;
  const campos = hijos.filter((hijo) => claseDe(hijo) !== 'repetible' && hijo !== campoEnOrigen);
  const desglose = listas[0];
  const enCelda = (campo: NodoDefinicion) => cabeEnCelda({ ...campo, dato: { ...campo.dato, solo_si: undefined } });
  const valida =
    claseDe(nodo) === 'repetible' &&
    !!nodo.dato.espejo_de &&
    listas.length === 1 &&
    campos.length > 0 &&
    campos.every(enCelda) &&
    !!desglose.dato.espejo_de &&
    !!desglose.dato.solo_si &&
    (desglose.hijos || []).length > 0 &&
    desglose.hijos.every(cabeEnCelda);
  return valida ? { campos, desglose, campoEnOrigen } : null;
}

/** Lista de documentos adicionales: cada fila con su nombre (texto) y su archivo (documento). */
export interface ListaDocumentos {
  nodo: NodoDefinicion;
  nombre: NodoDefinicion;
  archivo: NodoDefinicion;
}

/** Submódulo que solo tiene documentos: los fijos y, como mucho, una lista de adicionales. */
export interface EstructuraDocumentos {
  fijos: NodoDefinicion[];
  lista: ListaDocumentos | null;
}

/**
 * Estructura del submódulo si se dibuja como una sola tabla de documentos (p. ej. Anexos: la carta,
 * el presupuesto y los otros anexos), o null si no: todos sus campos son documentos, salvo como mucho
 * una lista (no espejo) cuyas filas tienen exactamente un texto (el nombre) y un documento (el archivo).
 * Sin solo_si, que la tabla no maneja.
 */
export function estructuraDeDocumentos(nodos: NodoDefinicion[]): EstructuraDocumentos | null {
  const campos = nodos || [];
  const fijos = campos.filter((nodo) => claseDe(nodo) === 'documento');
  const listas = campos.filter((nodo) => claseDe(nodo) === 'repetible');
  if (!campos.length || fijos.length + listas.length !== campos.length || listas.length > 1 || campos.some((nodo) => nodo.dato.solo_si)) {
    return null;
  }
  if (!listas.length) {
    return { fijos, lista: null };
  }
  const hijos = listas[0].hijos || [];
  const nombre = hijos.find((hijo) => claseDe(hijo) === 'input' && !hijo.dato.solo_si);
  const archivo = hijos.find((hijo) => claseDe(hijo) === 'documento' && !hijo.dato.solo_si);
  if (hijos.length !== 2 || !nombre || !archivo || listas[0].dato.espejo_de) {
    return null;
  }
  return { fijos, lista: { nodo: listas[0], nombre, archivo } };
}

/**
 * Campos de catálogo encadenados por depende_de (p. ej. plan → objetivo → estrategia → programa),
 * en el orden de la cadena: el primero (de una opción) no depende de ningún otro y cada uno depende
 * del anterior; los de abajo pueden ser multiple. Null si los nodos no son todos catálogos sin
 * solo_si encadenados así.
 */
export function cadenaDeCatalogos(nodos: NodoDefinicion[]): NodoDefinicion[] | null {
  const campos = nodos || [];
  if (campos.length < 2 || campos.some((nodo) => claseDe(nodo) !== 'catalogo' || nodo.dato.solo_si)) {
    return null;
  }
  const raices = campos.filter((nodo) => !nodo.dato.depende_de);
  if (raices.length !== 1 || raices[0].dato.multiple) {
    return null;
  }
  const cadena = [raices[0]];
  while (cadena.length < campos.length) {
    const anterior = cadena[cadena.length - 1].dato.clave;
    const siguientes = campos.filter((nodo) => nodo.dato.depende_de === anterior);
    if (siguientes.length !== 1) {
      return null;
    }
    cadena.push(siguientes[0]);
  }
  return cadena;
}
