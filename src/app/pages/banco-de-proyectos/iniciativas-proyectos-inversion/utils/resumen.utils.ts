import { Datos, NodoDefinicion } from './iniciativa.models';
import { VALOR_CASILLA_MARCADA } from './constantes';
import { calcularNumero, esCalculoNumerico } from './calculados.utils';
import { esVisible, tieneValor } from './campos.utils';
import { filasDe, opcionesDeReferencia } from './filas.utils';
import { claseDe, ClaseNodo, ContextoFormulario, esObjeto, formatearNumero } from './formulario.utils';

/** Tabla resumen de las listas que se editan debajo de la tabla (grupo repetible). */

/** Tipos de campo que el resumen muestra por defecto cuando la lista no tiene COLUMNAS_RESUMEN. */
const TIPOS_RESUMEN_POR_DEFECTO: ClaseNodo[] = ['input', 'numeric', 'catalogo'];

/** Campo que resume una fila cuando la lista no tiene columnas configuradas: el primero de texto, número o catálogo. */
export function campoResumenPorDefecto(nodo: NodoDefinicion): NodoDefinicion | null {
  return (nodo.hijos || []).find((hijo) => TIPOS_RESUMEN_POR_DEFECTO.includes(claseDe(hijo)) && !hijo.dato.solo_si) || null;
}

/**
 * Si una fila tiene diligenciado todo lo obligatorio que aplica, incluidas sus listas internas
 * (con su mínimo). Es solo una guía para la tabla resumen: la validación la hace el servidor.
 */
export function filaCompleta(nodos: NodoDefinicion[], datos: Datos, contexto: ContextoFormulario): boolean {
  return (nodos || []).every((nodo) => !nodo.dato.clave || !esVisible(nodo, datos) || campoCompleto(nodo, datos, contexto));
}

function campoCompleto(nodo: NodoDefinicion, datos: Datos, contexto: ContextoFormulario): boolean {
  const valor = datos ? datos[nodo.dato.clave] : undefined;
  switch (claseDe(nodo)) {
    case 'grupo':
      return filaCompleta(nodo.hijos, esObjeto(valor) ? valor : {}, contexto);
    case 'repetible': {
      const filas = filasDe(valor);
      // Las filas de un espejo salen del origen: aquí no se exige cuántas hay.
      const minimo = nodo.dato.espejo_de ? 0 : Math.max(nodo.dato.min || 0, nodo.dato.required ? 1 : 0);
      return filas.length >= minimo && filas.every((fila) => filaCompleta(nodo.hijos, fila, contexto));
    }
    case 'calculado':
    case 'casilla':
    case 'matriz':
      return true;
    default:
      return !nodo.dato.required || tieneValor(valor);
  }
}

/** Texto de un campo de la fila para la tabla resumen; vacío si no tiene valor. Una lista interna muestra cuántas filas tiene. */
export function textoResumen(campo: NodoDefinicion, fila: Datos, filaOrigen: Datos | null, contexto: ContextoFormulario): string {
  const dato = campo.dato;
  const valor = fila ? fila[dato.clave] : undefined;
  switch (claseDe(campo)) {
    case 'repetible':
      return String(filasDe(valor).length);
    case 'numeric':
      return typeof valor === 'number' && isFinite(valor) ? formatearNumero(valor) : '';
    case 'calculado': {
      const calculado = esCalculoNumerico(campo) ? calcularNumero(dato, fila) : null;
      return calculado === null ? '' : formatearNumero(calculado);
    }
    case 'catalogo':
      return (Array.isArray(valor) ? valor : [valor])
        .filter((codigo) => codigo !== undefined && codigo !== null && codigo !== '')
        .map((codigo) => contexto.nombreEnCatalogo(dato.catalogo, String(codigo)))
        .join(', ');
    case 'referencia': {
      const ids = Array.isArray(valor) ? valor : [valor];
      return opcionesDeReferencia(dato, filaOrigen, contexto)
        .filter((opcion) => ids.includes(opcion.id))
        .map((opcion) => opcion.etiqueta)
        .join(', ');
    }
    case 'casilla':
      return valor === true ? VALOR_CASILLA_MARCADA : '';
    case 'documento':
      return valor && typeof valor === 'object' ? String(valor.nombre || '') : String(valor || '');
    default:
      return valor === undefined || valor === null ? '' : String(valor).trim();
  }
}
