import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { MensajesCargaService } from 'src/app/@core/services/mensajes-carga.service';
import { IniciativaService } from '../../banco-de-proyectos/iniciativas-proyectos-inversion/iniciativa.service';
import { HabilitarReporteIniciativasComponent } from './habilitar-reporte-iniciativas.component';

describe('HabilitarReporteIniciativasComponent', () => {
  let component: HabilitarReporteIniciativasComponent;
  let iniciativas: jasmine.SpyObj<IniciativaService>;

  beforeEach(() => {
    iniciativas = jasmine.createSpyObj('IniciativaService', ['habilitarFechasFormulacion']);
    iniciativas.habilitarFechasFormulacion.and.returnValue(of([]));
    TestBed.configureTestingModule({
      declarations: [HabilitarReporteIniciativasComponent],
      providers: [
        { provide: IniciativaService, useValue: iniciativas },
        { provide: MensajesCargaService, useValue: jasmine.createSpyObj('MensajesCargaService', ['mostrarMensajeCarga']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).overrideTemplate(HabilitarReporteIniciativasComponent, '');
    component = TestBed.createComponent(HabilitarReporteIniciativasComponent).componentInstance;
  });

  it('envía al mid el rango y solo el Id y el nombre de cada unidad', async () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true } as any));
    const inicio = new Date(2026, 11, 1);
    const fin = new Date(2026, 11, 15);
    component.unidadesInteres = [{ Id: '41', Nombre: 'OATI', FechaModificacion: '2026-01-01' }];
    component.formFechas.setValue({ fechaInicio: inicio, fechaFin: fin });

    component.guardar();
    await Promise.resolve();

    expect(iniciativas.habilitarFechasFormulacion).toHaveBeenCalledWith({
      fecha_inicio: inicio,
      fecha_fin: fin,
      unidades: [{ Id: '41', Nombre: 'OATI' }],
    });
    expect(component.unidadesInteres).toEqual([]);
  });

  it('muestra el mensaje del mid cuando no habilita las fechas', async () => {
    const fire = spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true } as any));
    iniciativas.habilitarFechasFormulacion.and.returnValue(
      throwError({ error: { Message: 'La fecha de inicio no puede ser posterior a la de fin.' } }),
    );
    component.unidadesInteres = [{ Id: '41', Nombre: 'OATI' }];
    component.formFechas.setValue({ fechaInicio: new Date(2026, 11, 15), fechaFin: new Date(2026, 11, 1) });

    component.guardar();
    await Promise.resolve();

    expect(fire.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      text: 'La fecha de inicio no puede ser posterior a la de fin.',
    }));
  });

  it('sin unidades o sin fechas no guarda', () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true } as any));
    component.guardar();
    component.unidadesInteres = [{ Id: '41', Nombre: 'OATI' }];
    component.guardar();
    expect(iniciativas.habilitarFechasFormulacion).not.toHaveBeenCalled();
  });
});
