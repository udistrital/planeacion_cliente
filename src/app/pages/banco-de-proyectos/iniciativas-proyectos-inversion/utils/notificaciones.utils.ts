import { NOTIFICACIONES } from './constantes';
import { AccionIniciativa, DescripcionNotificacion } from './iniciativa.models';

/** Un cambio de estado de una iniciativa, para notificarlo. */
export interface CambioDeEstado {
  iniciativaId: string;
  nombre: string;
  dependenciaId: string;
  /** Código del estado al que llegó. */
  estado: string;
  /** Acción que lo produjo; sin ella, fue el último veredicto de la OAP. */
  accion?: AccionIniciativa;
  /** Motivo del rechazo. */
  motivo?: string;
}

/** Notificación del cambio: la de su acción si tiene una propia, si no la del estado al que llegó; null si no se notifica. */
export function notificacionDe(cambio: CambioDeEstado): DescripcionNotificacion | null {
  return (cambio.accion && NOTIFICACIONES[cambio.accion]) || NOTIFICACIONES[cambio.estado] || null;
}

/** Texto de la notificación del cambio en el sistema; null si no se notifica. */
export function mensajeDeNotificacion(cambio: CambioDeEstado, nombreUnidad: string): string | null {
  const notificacion = notificacionDe(cambio);
  if (!notificacion) {
    return null;
  }
  return notificacion.mensaje
    .replace('[INICIATIVA]', cambio.nombre)
    .replace('[UNIDAD]', nombreUnidad || 'la unidad')
    .replace('[MOTIVO]', (cambio.motivo || '').trim());
}

/**
 * Texto sin los caracteres que dañan el correo. notificacion_mid borra las barras invertidas de los
 * datos ya convertidos a JSON: con comillas rectas el correo no sale, y los demás que el JSON o Go
 * escriben con barra (&, <, >, saltos de línea, espacios duros, invisibles) llegan como «u0026» o «n».
 */
function textoDeCorreo(texto?: string): string {
  return (texto || '')
    .replace(/"/g, `'`)
    .replace(/&/g, 'y')
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .replace(/\\/g, '/')
    .replace(/\s+/g, ' ')
    .replace(/\p{C}/gu, '')
    .trim();
}

/** Datos con los que SES llena la plantilla de correo. */
export function datosDeCorreo(cambio: CambioDeEstado, nombreUnidad: string): { [campo: string]: string } {
  return {
    NOMBRE_INICIATIVA: textoDeCorreo(cambio.nombre),
    NOMBRE_UNIDAD: textoDeCorreo(nombreUnidad) || 'la unidad',
    MOTIVO: textoDeCorreo(cambio.motivo),
  };
}

/**
 * A quién va el correo. Con un correo de pruebas, solo a él. Sin él, en un ambiente desplegado a
 * los destinatarios, y en local a nadie, para que una prueba no les escriba a personas reales.
 */
export function correosDestino(destinatarios: string[], correoPruebas: string, desplegado: boolean): string[] {
  const pruebas = (correoPruebas || '').trim();
  if (pruebas) {
    return [pruebas];
  }
  return desplegado ? destinatarios : [];
}

/**
 * A quién va la notificación en el sistema (por documento). Con un correo de pruebas, y siempre en
 * local, solo a quien hizo el cambio, para que una prueba no les llegue a personas reales. Sin él,
 * en un ambiente desplegado, a los destinatarios.
 */
export function documentosDestino(destinatarios: string[], actor: string, correoPruebas: string, desplegado: boolean): string[] {
  if ((correoPruebas || '').trim() || !desplegado) {
    const propio = (actor || '').trim();
    return propio ? [propio] : [];
  }
  return destinatarios;
}
