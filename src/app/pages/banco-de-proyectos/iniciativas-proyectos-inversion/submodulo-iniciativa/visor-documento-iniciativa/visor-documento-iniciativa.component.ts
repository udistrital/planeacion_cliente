import { Component, ElementRef, Inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { fromEvent, Subject } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';

export interface DatosVisorDocumento {
  url: string;
  nombre: string;
  /**
   * Ancho de la hoja al 100 %, en píxeles (carta: 816). Con él, la hoja ocupa PROPORCION_HOJA del
   * ancho del visor, con espacio a los lados, también cuando cambia el tamaño de la ventana; sin él,
   * se abre al 100 %.
   */
  anchoHoja?: number;
}

/** Parte del ancho del visor que ocupa la hoja cuando se conoce su ancho; el resto queda a los lados. */
const PROPORCION_HOJA = 0.86;

/** Zoom mínimo del visor del navegador. */
const ZOOM_MINIMO = 25;

/** Espera tras el último cambio de tamaño de la ventana antes de ajustar el zoom. */
const ESPERA_REDIMENSION_MS = 300;

/**
 * Modal para ver un documento (PDF) sin salir de la aplicación. El visor del navegador
 * dentro del iframe ya trae zoom, páginas y búsqueda. Se cierra con la X, con Esc o
 * haciendo clic fuera del modal.
 */
@Component({
  selector: 'app-visor-documento-iniciativa',
  templateUrl: './visor-documento-iniciativa.component.html',
  styleUrls: ['./visor-documento-iniciativa.component.scss'],
})
export class VisorDocumentoIniciativaComponent implements OnInit, OnDestroy {
  urlSegura: SafeResourceUrl | null = null;

  @ViewChild('contenedor', { static: true }) private contenedor!: ElementRef<HTMLElement>;
  /** Zoom con el que está cargado el PDF. */
  private zoom = 0;
  private readonly destruir$ = new Subject<void>();

  constructor(
    @Inject(MAT_DIALOG_DATA) public datos: DatosVisorDocumento,
    private dialogRef: MatDialogRef<VisorDocumentoIniciativaComponent>,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    // El PDF se carga cuando termina la animación de apertura, para que el visor y el zoom partan del tamaño final.
    this.dialogRef.afterOpened().pipe(takeUntil(this.destruir$)).subscribe(() => {
      this.cargar();
      if (this.datos.anchoHoja) {
        fromEvent(window, 'resize')
          .pipe(debounceTime(ESPERA_REDIMENSION_MS), takeUntil(this.destruir$))
          .subscribe(() => this.cargar());
      }
    });
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  cerrar(): void {
    this.dialogRef.close();
  }

  /**
   * Carga el PDF con el zoom que corresponde al ancho actual del visor; si es el mismo con el que
   * está cargado, no hace nada. El visor del navegador no cambia el zoom de un PDF ya cargado (ni
   * cambiando el fragmento de la URL), así que con otro zoom el iframe se crea de nuevo y el PDF
   * vuelve a la primera página.
   */
  private cargar(): void {
    const zoom = this.zoomPara(this.contenedor?.nativeElement.clientWidth || 0);
    if (zoom === this.zoom) {
      return;
    }
    this.zoom = zoom;
    const url = this.sanitizer.bypassSecurityTrustResourceUrl(`${this.datos.url}#page=1&zoom=${zoom}`);
    if (!this.urlSegura) {
      this.urlSegura = url;
      return;
    }
    this.urlSegura = null;
    setTimeout(() => (this.urlSegura = url));
  }

  /** Zoom, en porcentaje, con el que la hoja ocupa PROPORCION_HOJA del ancho del visor. */
  private zoomPara(anchoVisor: number): number {
    if (!this.datos.anchoHoja || !anchoVisor) {
      return 100;
    }
    return Math.max(ZOOM_MINIMO, Math.floor((anchoVisor * PROPORCION_HOJA * 100) / this.datos.anchoHoja));
  }
}
