import { Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, Observable } from 'rxjs';
import { catchError, map, switchMap, take } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { GestorDocumentalService } from 'src/app/@core/utils/gestor_documental.service';
import { mensajeDeError, IniciativaService } from './iniciativa.service';
import { VisorDocumentoIniciativaComponent } from './submodulo-iniciativa/visor-documento-iniciativa/visor-documento-iniciativa.component';

/**
 * Reporte en PDF de una iniciativa aprobada, desde el listado o desde la vista de la iniciativa: lo
 * pide al mid (que lo genera si al aprobarla no se pudo), lo trae del gestor documental y lo abre en el
 * visor de los anexos, donde el navegador deja descargarlo e imprimirlo.
 */
@Injectable({
  providedIn: 'root',
})
export class ReporteIniciativaService {
  constructor(private servicio: IniciativaService, private gestor: GestorDocumentalService, private dialogo: MatDialog) {}

  /** Abre el reporte o avisa por qué no se pudo; en los dos casos termina sin error. */
  abrir(iniciativaId: string): Observable<void> {
    return this.servicio.reporte(iniciativaId).pipe(
      switchMap((reporte) =>
        this.gestor.getByUUID(reporte.enlace).pipe(
          take(1),
          map((url: any) => {
            // getByUUID emite la URL local del archivo o, si falla, el error.
            if (typeof url !== 'string') {
              throw url;
            }
            this.dialogo.open(VisorDocumentoIniciativaComponent, {
              data: { url, nombre: reporte.nombre },
              width: '68vw',
              maxWidth: '95vw',
              height: '90vh',
              autoFocus: false,
            });
          }),
        ),
      ),
      catchError((error) => {
        Swal.fire({ icon: 'error', title: 'No se pudo abrir el reporte', text: mensajeDeError(error) });
        return EMPTY;
      }),
    );
  }
}
