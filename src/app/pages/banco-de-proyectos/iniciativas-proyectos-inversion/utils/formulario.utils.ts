import { Observable } from 'rxjs';
import {
  ColumnaResumen,
  Datos,
  Definicion,
  NodoDefinicion,
  ReferenciaDocumento,
  ResumenIniciativa,
  ResumenSubmodulo,
} from './iniciativa.models';

/**
 * Funciones puras del formulario dinámico. Repiten las reglas de forma del mid
 * (rutas, espejos, referencias, calculados) para armar la vista; la validación
 * definitiva siempre la hace el servidor.
 *
 * Aquí está lo que comparten: el contexto del formulario, la clase de cada nodo y los submódulos
 * de los módulos. El resto va por tema en <tema>.utils.ts: rutas, filas, calculados, traidos,
 * campos, disposicion (tablas y árbol), resumen y estructura.
 */

/** Prefijo de las rutas que leen la fila de origen de un espejo: "origen.<campo>". */
export const PREFIJO_ORIGEN = 'origen.';

/** En solo_si de un campo de un espejo: la fila de origen (su id o, en un espejo de catálogo, su código). */
export const CAMPO_ORIGEN = 'origen';

/** Contexto que comparten todos los niveles del formulario de un submódulo. */
export interface ContextoFormulario {
  claveSubmodulo: string;
  datosSubmodulo: Datos;
  relacionadas: { [submodulo: string]: Datos };
  soloLectura: boolean;
  errores: { [ruta: string]: string[] };
  /** Claves de las listas del nivel superior que se dibujan como tabla jerárquica (LISTAS_EN_TABLA). */
  listasEnTabla: string[];
  /** Grupos cuyos campos van en columnas (GRUPOS_EN_COLUMNAS). */
  gruposEnColumnas?: string[];
  /** Grupos de catálogos encadenados que se eligen en un árbol (GRUPOS_EN_ARBOL). */
  gruposEnArbol?: string[];
  /** Las secciones del nivel superior se pliegan y solo una queda abierta (SUBMODULOS_PLEGABLES). */
  seccionesPlegables?: boolean;
  /** Ícono de cada sección plegable, por clave (ICONOS_SECCIONES). */
  iconosSecciones?: { [seccion: string]: string };
  /** Columnas de la tabla resumen de las listas que se editan debajo de la tabla (COLUMNAS_RESUMEN). */
  columnasResumen?: { [lista: string]: ColumnaResumen[] };
  /** Devuelve el nombre de un elemento de catálogo ya cargado (o el código). */
  nombreEnCatalogo: (catalogo: string, codigo: string) => string;
  /**
   * Sube el archivo de un campo documento (ruta en la plantilla, sin ids de fila) y devuelve la
   * referencia, que queda en los datos.
   */
  subirDocumento?: (clave: string, archivo: File) => Observable<ReferenciaDocumento>;
  /**
   * Guarda el submódulo sin aviso. Lo piden el campo documento y la tabla de documentos después de
   * adjuntar, quitar o eliminar un archivo, para que el cambio quede en la iniciativa de una vez.
   */
  guardarAutomatico?: () => void;
}

export type ClaseNodo =
  | 'grupo'
  | 'repetible'
  | 'input'
  | 'numeric'
  | 'catalogo'
  | 'calculado'
  | 'referencia'
  | 'matriz'
  | 'casilla'
  | 'documento';

/** Cómo se dibuja un nodo: grupo (sin tipo) o el tipo del campo. */
export function claseDe(nodo: NodoDefinicion): ClaseNodo {
  return nodo.dato.type || 'grupo';
}

/** Número con separadores de Colombia: 19.528.962.455 o $ 19.528.962.455. */
export function formatearNumero(valor: number, moneda = false): string {
  return new Intl.NumberFormat('es-CO', {
    style: moneda ? 'currency' : 'decimal',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(valor);
}

/** Objeto JSON: ni lista ni null. */
export function esObjeto(valor: any): boolean {
  return !!valor && typeof valor === 'object' && !Array.isArray(valor);
}

/** Submódulos de todos los módulos de la construcción, en orden. */
export function submodulosDeDefinicion(definicion: Definicion): NodoDefinicion[] {
  return (definicion.modulos || []).reduce((todas, modulo) => todas.concat(modulo.hijos || []), [] as NodoDefinicion[]);
}

/** Submódulos de todos los módulos de la vista general, en orden. */
export function submodulosDeResumen(resumen: ResumenIniciativa): ResumenSubmodulo[] {
  return (resumen.modulos || []).reduce((todas, modulo) => todas.concat(modulo.submodulos || []), [] as ResumenSubmodulo[]);
}

/** Copia profunda de datos JSON (para editar sin tocar lo recibido). */
export function copiar<T>(valor: T): T {
  return valor === undefined ? valor : JSON.parse(JSON.stringify(valor));
}
