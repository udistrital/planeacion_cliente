import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { environment } from 'src/environments/environment';
import { DataRequest } from 'src/app/@core/models/interfaces/DataRequest.interface';
import { MensajesCargaService } from 'src/app/@core/services/mensajes-carga.service';
import { IniciativaService } from '../../banco-de-proyectos/iniciativas-proyectos-inversion/iniciativa.service';
import { FechasFormulacion } from '../../banco-de-proyectos/iniciativas-proyectos-inversion/utils';
import { RequestManager } from '../../services/requestManager';
import { DependenciaID } from '../gestion-usuarios/utils';

interface ProcesoFormulacion {
  Etiqueta: string;
  CodigoAbreviacion: string;
}

const PROCESO_FORMULACION_INICIATIVAS: ProcesoFormulacion = { Etiqueta: 'Formulación', CodigoAbreviacion: 'FIPI_SP' };

/** Consulta las fechas de formulación de iniciativas que rigen a una unidad. */
@Component({
  selector: 'app-visualizar-fechas-iniciativas',
  templateUrl: './visualizar-fechas-iniciativas.component.html',
  styleUrls: ['../habilitar-reporte/habilitar-reporte.component.scss', './visualizar-fechas-iniciativas.component.scss']
})
export class VisualizarFechasIniciativasComponent implements OnInit {

  unidades: DependenciaID[] = [];
  auxUnidades: DependenciaID[] = [];
  procesos: ProcesoFormulacion[] = [PROCESO_FORMULACION_INICIATIVAS];
  vCargaCorrecta = false;

  fechas: FechasFormulacion[] = [];
  mostrarResultados = false;
  sinResultados = false;
  unidadConsultada: DependenciaID;
  procesoConsultado: ProcesoFormulacion;
  columnasTabla: string[] = ['Unidad', 'Proceso', 'Fecha_Inicial', 'Fecha_Final'];

  formFechas = new FormGroup({
    unidad: new FormControl(null, Validators.required),
    proceso: new FormControl(null, Validators.required),
  });

  constructor(
    private request: RequestManager,
    private iniciativas: IniciativaService,
    private mensajesCarga: MensajesCargaService
  ) { }

  ngOnInit(): void {
    this.mensajesCarga.mostrarMensajeCarga();
    this.cargarUnidades();
  }

  /** Unidades que se pueden consultar: las mismas de Formulación. */
  cargarUnidades(): void {
    this.request.get(environment.PLANES_MID, 'formulacion/get_unidades').subscribe((data: DataRequest<DependenciaID[]>) => {
      if (data && data.Data && data.Data.length > 0) {
        this.unidades = data.Data;
        this.auxUnidades = [...this.unidades];
        this.vCargaCorrecta = true;
        Swal.close();
      } else {
        this.mostrarErrorCarga(null);
      }
    }, (error) => this.mostrarErrorCarga(error));
  }

  vBotonBuscar(): boolean {
    return this.vCargaCorrecta && this.formFechas.valid;
  }

  buscarFechas(): void {
    if (!this.vBotonBuscar()) {
      return;
    }
    const { unidad, proceso } = this.formFechas.value;
    this.alCambiarFiltro();
    this.mensajesCarga.mostrarMensajeCarga(true);
    this.iniciativas.fechasFormulacion(unidad.Id).subscribe((fechas) => {
      Swal.close();
      this.unidadConsultada = unidad;
      this.procesoConsultado = proceso;
      if (fechas && fechas.encontrado) {
        this.fechas = [fechas];
        this.mostrarResultados = true;
      } else {
        this.fechas = [];
        this.sinResultados = true;
      }
    }, () => {
      Swal.fire({
        title: 'Error en la operación',
        text: 'No se pudieron consultar las fechas de formulación. Intente de nuevo por favor.',
        icon: 'error',
        showConfirmButton: false,
        timer: 2500
      });
    });
  }

  limpiarFormulario(): void {
    this.formFechas.reset();
    this.auxUnidades = [...this.unidades];
    this.fechas = [];
    this.alCambiarFiltro();
  }

  alCambiarFiltro(): void {
    this.mostrarResultados = false;
    this.sinResultados = false;
  }

  onKey(value: string): void {
    const filtro = (value || '').trim().toLowerCase();
    this.auxUnidades = this.unidades.filter(unidad => unidad.Nombre.toLowerCase().includes(filtro));
  }

  /** DD/MM/AAAA del día guardado (en UTC). */
  formatearFecha(fechaOriginal: string): string {
    const fechaObjeto = new Date(fechaOriginal);
    const dia = fechaObjeto.getUTCDate().toString().padStart(2, '0');
    const mes = (fechaObjeto.getUTCMonth() + 1).toString().padStart(2, '0');
    const anio = fechaObjeto.getUTCFullYear();
    return `${dia}/${mes}/${anio}`;
  }

  private mostrarErrorCarga(error: any): void {
    this.vCargaCorrecta = false;
    Swal.fire({
      title: 'Error en la operación',
      text: (error && typeof error.error === 'string' && error.error) || 'No se encontraron datos registrados',
      icon: 'warning',
      showConfirmButton: false,
      timer: 2500
    });
  }
}
