import {
  CambioDeEstado,
  correosDestino,
  datosDeCorreo,
  documentosDestino,
  mensajeDeNotificacion,
  notificacionDe,
} from './notificaciones.utils';

describe('notificaciones.utils', () => {
  const cambio = (estado: string, extra: Partial<CambioDeEstado> = {}): CambioDeEstado => ({
    iniciativaId: 'p1',
    nombre: 'Laboratorio de datos',
    dependenciaId: '41',
    estado,
    ...extra,
  });

  it('arma el texto con la iniciativa y la unidad', () => {
    expect(mensajeDeNotificacion(cambio('PA_IPI'), 'BIENESTAR')).toBe(
      'La iniciativa «Laboratorio de datos» de BIENESTAR fue enviada al Jefe de la unidad para su aprobación.',
    );
  });

  it('el rechazo lleva el motivo y la retractación tiene su propio texto', () => {
    expect(mensajeDeNotificacion(cambio('RCH_IPI', { accion: 'rechazar', motivo: ' No es de inversión. ' }), 'BIENESTAR')).toContain(
      'Motivo: No es de inversión.',
    );
    expect(mensajeDeNotificacion(cambio('PC_IPI', { accion: 'retractar-rechazo' }), 'BIENESTAR')).toContain('se retractó del rechazo');
    expect(mensajeDeNotificacion(cambio('PC_IPI', { accion: 'devolver' }), 'BIENESTAR')).toContain('devuelta con observaciones');
  });

  it('sin nombre de unidad dice «la unidad», y los estados sin texto no se notifican', () => {
    expect(mensajeDeNotificacion(cambio('APR_IPI'), '')).toBe('La OAP aprobó la iniciativa «Laboratorio de datos» de la unidad.');
    expect(mensajeDeNotificacion(cambio('EF_IPI'), 'BIENESTAR')).toBeNull();
  });

  it('cada aviso tiene su plantilla de correo; la retractación, la suya aunque llegue a Por corregir', () => {
    expect(notificacionDe(cambio('PA_IPI')).correo).toBe('IPA');
    expect(notificacionDe(cambio('PC_IPI', { accion: 'devolver' })).correo).toBe('IPC');
    expect(notificacionDe(cambio('PC_IPI', { accion: 'retractar-rechazo' })).correo).toBe('IRR');
    expect(notificacionDe(cambio('EF_IPI'))).toBeNull();
  });

  it('solo llevan correo los estados importantes; el inicio de la revisión de la OAP va solo en el sistema', () => {
    for (const estado of ['PA_IPI', 'PR_IPI', 'PC_IPI', 'APR_IPI', 'RCH_IPI']) {
      expect(notificacionDe(cambio(estado)).correo).toBeTruthy();
    }
    expect(notificacionDe(cambio('ER_IPI')).mensaje).toContain('inició la revisión');
    expect(notificacionDe(cambio('ER_IPI')).correo).toBeUndefined();
  });

  it('el correo lleva la iniciativa, la unidad y el motivo', () => {
    expect(datosDeCorreo(cambio('RCH_IPI', { motivo: ' No es de inversión. ' }), '')).toEqual({
      NOMBRE_INICIATIVA: 'Laboratorio de datos',
      NOMBRE_UNIDAD: 'la unidad',
      MOTIVO: 'No es de inversión.',
    });
  });

  it('el correo no lleva los caracteres que notificacion_mid daña; las tildes y las demás comillas quedan igual', () => {
    const datos = datosDeCorreo(
      cambio('RCH_IPI', { nombre: 'SEDE "BOSA" & «ÑANDÚ»', motivo: 'Falta:\n\n\tel <anexo>\\plano\u00a0dos\u200b\u00ad.' }),
      'Investigación & "Extensión"',
    );
    expect(datos).toEqual({
      NOMBRE_INICIATIVA: `SEDE 'BOSA' y «ÑANDÚ»`,
      NOMBRE_UNIDAD: `Investigación y 'Extensión'`,
      MOTIVO: 'Falta: el ‹anexo›/plano dos.',
    });
    expect(JSON.stringify(datos)).not.toContain('\\');
  });

  it('con correo de pruebas va solo a él, aun habilitadas; sin él, a los destinatarios si están habilitadas y si no a nadie', () => {
    const destinatarios = ['jefe@udistrital.edu.co', 'asistente@udistrital.edu.co'];
    expect(correosDestino(destinatarios, ' pruebas@correo.com ', true)).toEqual(['pruebas@correo.com']);
    expect(correosDestino([], 'pruebas@correo.com', false)).toEqual(['pruebas@correo.com']);
    expect(correosDestino(destinatarios, '', true)).toEqual(destinatarios);
    expect(correosDestino(destinatarios, '', false)).toEqual([]);
  });

  it('la notificación en el sistema, con correo de pruebas o sin habilitarlas, va solo a quien hizo el cambio; habilitadas y sin él, a los destinatarios', () => {
    const destinatarios = ['1010', '2020'];
    expect(documentosDestino(destinatarios, ' 3030 ', 'pruebas@correo.com', true)).toEqual(['3030']);
    expect(documentosDestino(destinatarios, '3030', '', false)).toEqual(['3030']);
    expect(documentosDestino(destinatarios, '3030', '', true)).toEqual(destinatarios);
    expect(documentosDestino(destinatarios, '', 'pruebas@correo.com', true)).toEqual([]);
  });
});
