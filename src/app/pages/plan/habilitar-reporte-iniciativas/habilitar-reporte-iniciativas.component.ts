import { Component } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import Swal from 'sweetalert2';
import { MensajesCargaService } from 'src/app/@core/services/mensajes-carga.service';
import { IniciativaService } from '../../banco-de-proyectos/iniciativas-proyectos-inversion/iniciativa.service';
import { Unidad } from '../habilitar-reporte/utils';

/**
 * Planeación habilita las fechas de formulación de iniciativas a unas unidades. El mid deja cada
 * unidad solo en el rango que se guarda.
 */
@Component({
  selector: 'app-habilitar-reporte-iniciativas',
  templateUrl: './habilitar-reporte-iniciativas.component.html',
  styleUrls: ['../habilitar-reporte/habilitar-reporte.component.scss', './habilitar-reporte-iniciativas.component.scss']
})
export class HabilitarReporteIniciativasComponent {

  tipoSelected = false;
  banderaUnidadesInteres = false;
  tipo: string;
  unidadesInteres: Unidad[] = [];

  selectTipo = new FormControl();
  formFechas = new FormGroup({
    fechaInicio: new FormControl(''),
    fechaFin: new FormControl('')
  });

  constructor(
    private iniciativas: IniciativaService,
    private mensajesCarga: MensajesCargaService
  ) { }

  manejarCambiosUnidadesInteres(nuevasUnidades: Unidad[]): void {
    this.unidadesInteres = nuevasUnidades || [];
  }

  onChangeProceso(tipo: string): void {
    this.tipoSelected = !!tipo;
    this.tipo = tipo;
  }

  mostrarTablaUnidades(): void {
    this.banderaUnidadesInteres = true;
  }

  guardar(): void {
    if (this.unidadesInteres.length === 0) {
      this.mostrarMensaje('warning', 'Por favor seleccione las unidades de interés para continuar');
      return;
    }

    const fechaInicio = this.formFechas.get('fechaInicio').value;
    const fechaFin = this.formFechas.get('fechaFin').value;
    if (!fechaInicio || !fechaFin) {
      this.mostrarMensaje('error', 'Por favor complete las fechas para continuar');
      return;
    }

    Swal.fire({
      title: 'Habilitar Fechas',
      text: '¿Desea habilitar la formulación de iniciativas para proyectos de inversión para las unidades seleccionadas?',
      showCancelButton: true,
      confirmButtonText: 'Sí',
      cancelButtonText: 'No',
      allowOutsideClick: false,
    }).then((result) => {
      if (result.isConfirmed) {
        this.habilitar(fechaInicio, fechaFin);
      }
    });
  }

  limpiarForm(): void {
    this.tipo = undefined;
    this.tipoSelected = false;
    this.selectTipo.setValue('');
    this.unidadesInteres = [];
    this.banderaUnidadesInteres = false;
    this.formFechas.reset({ fechaInicio: '', fechaFin: '' });
  }

  private habilitar(fechaInicio: Date, fechaFin: Date): void {
    this.mensajesCarga.mostrarMensajeCarga(true);
    const unidades = this.unidadesInteres.map(({ Id, Nombre }) => ({ Id, Nombre }));
    this.iniciativas.habilitarFechasFormulacion({ fecha_inicio: fechaInicio, fecha_fin: fechaFin, unidades })
      .subscribe(() => {
        Swal.fire({
          title: 'Fechas Actualizadas',
          icon: 'success',
          showConfirmButton: false,
          timer: 2500
        });
        this.limpiarForm();
      }, (error) => {
        const mensaje = error && error.error && error.error.Message;
        this.mostrarMensaje('error', mensaje || 'Hubo un problema al procesar la solicitud. Por favor, inténtelo de nuevo.');
      });
  }

  private mostrarMensaje(icon: 'warning' | 'error', texto: string): void {
    Swal.fire({
      title: 'Error en la operación',
      text: texto,
      icon,
      showConfirmButton: false,
      timer: 2500
    });
  }
}
