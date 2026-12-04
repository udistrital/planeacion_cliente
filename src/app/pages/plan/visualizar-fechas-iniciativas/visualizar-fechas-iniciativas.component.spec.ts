import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MensajesCargaService } from 'src/app/@core/services/mensajes-carga.service';
import { IniciativaService } from '../../banco-de-proyectos/iniciativas-proyectos-inversion/iniciativa.service';
import { RequestManager } from '../../services/requestManager';
import { VisualizarFechasIniciativasComponent } from './visualizar-fechas-iniciativas.component';

describe('VisualizarFechasIniciativasComponent', () => {
  let component: VisualizarFechasIniciativasComponent;
  let iniciativas: jasmine.SpyObj<IniciativaService>;

  beforeEach(() => {
    const request = jasmine.createSpyObj('RequestManager', ['get']);
    request.get.and.returnValue(of({ Data: [{ Id: 41, Nombre: 'OATI' }, { Id: 42, Nombre: 'Facultad de Ingeniería' }] }));
    iniciativas = jasmine.createSpyObj('IniciativaService', ['fechasFormulacion']);
    TestBed.configureTestingModule({
      declarations: [VisualizarFechasIniciativasComponent],
      providers: [
        { provide: RequestManager, useValue: request },
        { provide: IniciativaService, useValue: iniciativas },
        { provide: MensajesCargaService, useValue: jasmine.createSpyObj('MensajesCargaService', ['mostrarMensajeCarga']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).overrideTemplate(VisualizarFechasIniciativasComponent, '');
    component = TestBed.createComponent(VisualizarFechasIniciativasComponent).componentInstance;
    component.ngOnInit();
  });

  it('filtra las unidades por nombre', () => {
    component.onKey(' ingen');
    expect(component.auxUnidades.map(unidad => unidad.Id)).toEqual([42]);
  });

  it('consulta las fechas de la unidad y las muestra como días', () => {
    iniciativas.fechasFormulacion.and.returnValue(
      of({ encontrado: true, fecha_inicio: '2026-12-01T05:00:00Z', fecha_fin: '2026-12-15T05:00:00Z' }),
    );
    component.formFechas.setValue({ unidad: component.unidades[0], proceso: component.procesos[0] });

    component.buscarFechas();

    expect(iniciativas.fechasFormulacion).toHaveBeenCalledWith(41);
    expect(component.mostrarResultados).toBeTrue();
    expect(component.formatearFecha(component.fechas[0].fecha_inicio)).toBe('01/12/2026');
  });

  it('avisa cuando la unidad no tiene fechas', () => {
    iniciativas.fechasFormulacion.and.returnValue(of({ encontrado: false }));
    component.formFechas.setValue({ unidad: component.unidades[0], proceso: component.procesos[0] });

    component.buscarFechas();

    expect(component.sinResultados).toBeTrue();
  });
});
