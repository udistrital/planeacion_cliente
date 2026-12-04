import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import Swal from 'sweetalert2';
import { GestorDocumentalService } from 'src/app/@core/utils/gestor_documental.service';
import { IniciativaService } from '../iniciativa.service';
import { NotificacionesIniciativaService } from '../notificaciones-iniciativa.service';
import { Datos, Definicion, Estado, NodoDefinicion, ResumenIniciativa, SubmoduloConRelacionadas, SubmoduloVista } from '../utils';
import { submodulosDeResumen } from '../utils/formulario.utils';
import { SubmoduloIniciativaComponent } from './submodulo-iniciativa.component';

const estado = (codigo: string): Estado => ({ codigo_abreviacion: codigo, nombre: codigo });

const submodulo = (clave: string): NodoDefinicion => ({
  id: clave,
  nombre: `Submódulo ${clave}`,
  descripcion: '',
  hijos: [],
  dato: { clave, required: false },
});

const DEFINICION: Definicion = {
  modulos: [{ id: 'm', nombre: 'Módulo', descripcion: '', hijos: [submodulo('a'), submodulo('b')], dato: { clave: 'm', required: false } }],
};

function resumen(): ResumenIniciativa {
  return {
    id: 'ini',
    nombre: 'Iniciativa',
    dependencia_id: '1',
    estado: estado('EF_IPI'),
    fuera_de_fechas: false,
    permisos: { editar: true, observar: false, aprobar_submodulos: false, ver_reporte: false, acciones: [] },
    modulos: [
      {
        clave: 'm',
        nombre: 'Módulo',
        submodulos: ['a', 'b'].map((clave) => ({
          clave,
          nombre: `Submódulo ${clave}`,
          estado: estado('SIN_FORMULAR'),
          accion: 'formular' as const,
          observaciones: 0,
          dependientes: [],
        })),
      },
    ],
  };
}

function vista(version: number, datos: Datos = {}, codigo = 'FORMULADO'): SubmoduloVista {
  return { estado: estado(codigo), datos, observaciones: [], version, errores: [] };
}

describe('SubmoduloIniciativaComponent (respuestas que llegan después de pasar a otro submódulo)', () => {
  let fixture: ComponentFixture<SubmoduloIniciativaComponent>;
  let componente: SubmoduloIniciativaComponent;
  let parametros: BehaviorSubject<ParamMap>;
  let servicio: jasmine.SpyObj<IniciativaService>;
  /** La carga de cada submódulo queda abierta hasta responderCarga. */
  let cargas: { [clave: string]: Subject<SubmoduloConRelacionadas> };

  function ir(clave: string): void {
    parametros.next(convertToParamMap({ id: 'ini', clave }));
    tick();
  }

  function responderCarga(clave: string, respuesta: SubmoduloVista): void {
    cargas[clave].next({ submodulo: respuesta, relacionadas: {} });
    cargas[clave].complete();
  }

  function iniciar(clave: string): void {
    parametros.next(convertToParamMap({ id: 'ini', clave }));
    fixture = TestBed.createComponent(SubmoduloIniciativaComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
    flushMicrotasks();
    tick();
  }

  const estadoEnMenu = (clave: string) =>
    submodulosDeResumen(componente.resumen).find((s) => s.clave === clave).estado.codigo_abreviacion;

  beforeEach(async () => {
    parametros = new BehaviorSubject<ParamMap>(convertToParamMap({}));
    cargas = {};
    servicio = jasmine.createSpyObj<IniciativaService>('IniciativaService', [
      'actor',
      'resumen',
      'definicion',
      'submodulo',
      'guardarSubmodulo',
      'nombreEnCatalogo',
    ]);
    servicio.actor.and.returnValue(of({ usuario: '1020', roles: ['FORMULADOR'] }));
    servicio.resumen.and.callFake(() => of(resumen()));
    servicio.definicion.and.returnValue(of(DEFINICION));
    servicio.submodulo.and.callFake((iniciativaId: string, clave: string) => (cargas[clave] = new Subject<SubmoduloConRelacionadas>()));
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true }) as any);
    spyOn(Swal, 'close');

    TestBed.configureTestingModule({
      declarations: [SubmoduloIniciativaComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: parametros } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: IniciativaService, useValue: servicio },
        { provide: NotificacionesIniciativaService, useValue: { notificar: jasmine.createSpy('notificar') } },
        { provide: MatDialog, useValue: {} },
        { provide: GestorDocumentalService, useValue: {} },
      ],
    });
    TestBed.overrideTemplate(SubmoduloIniciativaComponent, '');
    await TestBed.compileComponents();
  });

  it('si pasa a otro submódulo antes de que responda la carga, la del anterior se cancela y no se muestra', fakeAsync(() => {
    iniciar('a');
    ir('b');
    responderCarga('b', vista(7, { campo: 'de b' }));
    responderCarga('a', vista(1, { campo: 'de a' }));

    expect(componente.claveActual).toBe('b');
    expect(componente.datos).toEqual({ campo: 'de b' });
    expect(componente.submodulo.version).toBe(7);
  }));

  it('si el Guardar responde cuando ya está en otro submódulo, no cambia lo que se ve y deja el estado en el menú', fakeAsync(() => {
    iniciar('a');
    responderCarga('a', vista(1, { campo: 'de a' }));
    const guardado = new Subject<SubmoduloVista>();
    servicio.guardarSubmodulo.and.returnValue(guardado);
    componente.guardar();
    flushMicrotasks();
    ir('b');
    responderCarga('b', vista(7, { campo: 'de b' }));
    (Swal.fire as jasmine.Spy).calls.reset();

    guardado.next(vista(2, { campo: 'de a' }, 'FORMULADO_A'));
    guardado.complete();

    expect(servicio.guardarSubmodulo).toHaveBeenCalledWith('ini', 'a', 1, { campo: 'de a' });
    expect(componente.datos).toEqual({ campo: 'de b' });
    expect(componente.submodulo.version).toBe(7);
    expect(componente.guardando).toBeFalse();
    expect(estadoEnMenu('a')).toBe('FORMULADO_A');
    expect(Swal.fire).not.toHaveBeenCalled();
  }));

  it('un guardado sin aviso que esperaba al Guardar sale con la versión que este respondió, aunque ya esté en otro', fakeAsync(() => {
    iniciar('a');
    responderCarga('a', vista(1));
    const guardado = new Subject<SubmoduloVista>();
    servicio.guardarSubmodulo.and.returnValues(guardado, of(vista(3)));
    componente.guardar();
    flushMicrotasks();
    // Se adjuntó un documento mientras se guardaba: espera a que el Guardar responda.
    componente.contexto.guardarAutomatico();
    expect(servicio.guardarSubmodulo).toHaveBeenCalledTimes(1);
    ir('b');
    responderCarga('b', vista(7));

    guardado.next(vista(2));
    guardado.complete();

    expect(servicio.guardarSubmodulo).toHaveBeenCalledTimes(2);
    expect(servicio.guardarSubmodulo.calls.mostRecent().args.slice(0, 3)).toEqual(['ini', 'a', 2]);
    expect(componente.submodulo.version).toBe(7);
  }));
});
