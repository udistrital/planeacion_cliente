import { Datos, NodoDefinicion } from './iniciativa.models';
import { asegurarMatriz, calcular } from './calculados.utils';
import { filasDe, filasDeRuta, nuevoIdFila, opcionesDeReferencia, prefijoDeClave, sincronizarEspejo } from './filas.utils';
import { claseDe, ContextoFormulario, esObjeto } from './formulario.utils';

/** Datos con la forma de la definición antes de dibujar. */

/** Fila nueva de filas_adicionales, con el origen que la distingue y su estructura lista. */
export function nuevaFilaAgregada(nodo: NodoDefinicion, contexto: ContextoFormulario): Datos {
  const fila = { id: nuevoIdFila(prefijoDeClave(nodo.dato.clave)), origen: nodo.dato.filas_adicionales.origen };
  return prepararEstructura(nodo.hijos, fila, contexto);
}

/**
 * Deja los datos con la forma de la definición antes de dibujar: objetos en los
 * grupos, listas en los repetibles (con las filas de espejo sincronizadas) y
 * matrices completas. Así las vistas solo leen y editan, sin crear estructura.
 */
export function prepararEstructura(nodos: NodoDefinicion[], datos: Datos, contexto: ContextoFormulario): Datos {
  for (const nodo of nodos || []) {
    const clave = nodo.dato.clave;
    if (!clave) {
      continue;
    }
    switch (claseDe(nodo)) {
      case 'grupo':
        datos[clave] = esObjeto(datos[clave]) ? datos[clave] : {};
        prepararEstructura(nodo.hijos, datos[clave], contexto);
        break;
      case 'repetible': {
        let filas = filasDe(datos[clave]);
        if (nodo.dato.espejo_de) {
          filas = sincronizarEspejo(filas, filasDeRuta(nodo.dato.espejo_de, contexto), prefijoDeClave(clave), nodo.dato.filas_adicionales);
        }
        filas.forEach((fila) => prepararEstructura(nodo.hijos, fila, contexto));
        datos[clave] = filas;
        break;
      }
      case 'matriz':
        datos[clave] = asegurarMatriz(nodo.dato, datos[clave]);
        break;
      case 'calculado':
        // Si lo guardado es el valor propuesto, el campo se deja vacío: así sigue el
        // propuesto (el servidor lo recalcula) y solo se conserva lo que el usuario escriba.
        if (nodo.dato.editable && datos[clave] === calcular(nodo, nodos, datos, contexto)) {
          datos[clave] = '';
        }
        break;
      case 'referencia':
        // La referencia a la fila marcada (p. ej. la alternativa que pasa a Preparación) se llena
        // sola con la que esté marcada, aunque lo guardado apunte a otra.
        if (nodo.dato.marcada_en) {
          const marcada = opcionesDeReferencia(nodo.dato, null, contexto)[0];
          datos[clave] = marcada ? marcada.id : '';
        }
        break;
    }
  }
  return datos;
}
