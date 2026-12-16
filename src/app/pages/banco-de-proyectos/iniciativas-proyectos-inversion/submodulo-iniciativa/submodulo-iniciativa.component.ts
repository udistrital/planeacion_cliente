import { ScrollDispatcher } from '@angular/cdk/scrolling';
import { Component, ElementRef, NgZone, OnDestroy, OnInit } from '@angular/core';
import { MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, from, Observable, of, Subject, Subscription } from 'rxjs';
import { switchMap, takeUntil, tap } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { GestorDocumentalService } from 'src/app/@core/utils/gestor_documental.service';
import { mensajeDeError, IniciativaService } from '../iniciativa.service';
import { NotificacionesIniciativaService } from '../notificaciones-iniciativa.service';
import {
  Datos,
  Definicion,
  Estado,
  ESTADO_INICIATIVA_APROBADA,
  ESTADO_SUBMODULO_APROBADO,
  ESTADO_SUBMODULO_CON_OBSERVACIONES,
  COLUMNAS_RESUMEN,
  GRUPOS_EN_ARBOL,
  GRUPOS_EN_COLUMNAS,
  HTTP_CONFLICTO,
  ICONOS_SECCIONES,
  LISTAS_EN_TABLA,
  NodoDefinicion,
  ReferenciaDocumento,
  ResumenIniciativa,
  ResumenSubmodulo,
  RUTA_INICIATIVAS,
  SubmoduloVista,
  SUBMODULOS_PLEGABLES,
  Veredicto,
  VEREDICTOS,
} from '../utils';
import { dependientesDe, estadoTrasVeredicto, estaAprobado, veredictoDe } from '../utils/estados.utils';
import { estructuraDeDocumentos, EstructuraDocumentos } from '../utils/disposicion.utils';
import { prepararEstructura } from '../utils/estructura.utils';
import { ContextoFormulario, copiar, submodulosDeDefinicion, submodulosDeResumen } from '../utils/formulario.utils';
import { indexarPorRuta } from '../utils/rutas.utils';
import { GuardadoEnCola } from '../utils/guardado.utils';
import { registrarContenedorConScroll } from '../utils/scroll.utils';
import {
  DatosObservaciones,
  ObservacionesSubmoduloIniciativaComponent,
} from './observaciones-submodulo-iniciativa/observaciones-submodulo-iniciativa.component';

/**
 * Lo que se mostró en una carga del submódulo. Cada guardado sale con la versión de su pantalla y su
 * respuesta se aplica a ella: si el usuario ya pasó a otro submódulo, lo que responde el servidor
 * actualiza el menú, pero no cambia lo que se ve ahora.
 */
interface Pantalla {
  iniciativaId: string;
  clave: string;
  nombre: string;
  datos: Datos;
  /** Con la que sale el próximo guardado: la última que respondió el servidor. */
  version: number;
  /** Guardados sin aviso (contexto.guardarAutomatico). */
  cola: GuardadoEnCola;
  /** Corre el botón Guardar o el veredicto. */
  guardando: boolean;
  /** Se pidió un guardado sin aviso mientras corría el Guardar: se hace cuando este responda. */
  guardarTrasGuardar: boolean;
}

/**
 * Formulario de un submódulo (hoja) de la iniciativa. El formulario se arma con la
 * definición de la plantilla; el servidor valida y decide el estado del submódulo.
 * Lo que el usuario hace aquí (formular, revisar o consultar) lo dice el mid en el resumen.
 * Fuera de las fechas de la unidad se muestra en solo lectura; si las fechas se cierran con
 * el submódulo abierto, el mid rechaza el guardado (409) y el submódulo se recarga así.
 *
 * Revisar: el Jefe solo observa; la OAP da el veredicto «Aprobado» o «Con observaciones». Si
 * el último veredicto cambia el estado de la iniciativa, se notifica y la pantalla se recarga
 * con los permisos nuevos.
 */
@Component({
  selector: 'app-submodulo-iniciativa',
  templateUrl: './submodulo-iniciativa.component.html',
  styleUrls: ['./submodulo-iniciativa.component.scss'],
})
export class SubmoduloIniciativaComponent implements OnInit, OnDestroy {
  readonly veredictos = VEREDICTOS;
  resumen: ResumenIniciativa | null = null;
  nodo: NodoDefinicion | null = null;
  /** Si el submódulo solo tiene documentos (Anexos), se dibuja como una sola tabla; si no, null. */
  documentos: EstructuraDocumentos | null = null;
  submodulo: SubmoduloVista | null = null;
  datos: Datos = {};
  contexto: ContextoFormulario | null = null;
  cargando = true;
  private usuario = '';
  private iniciativaId: string;
  private clave: string;
  private relacionadas: { [submodulo: string]: Datos } = {};
  /** La definición es la plantilla y no cambia: se pide una vez por iniciativa, no en cada submódulo. */
  private definicion: Definicion | null = null;
  /** Lo que está en pantalla; se arma en mostrar. */
  private pantalla: Pantalla | null = null;
  /** Carga en curso: se cancela si el usuario pasa a otro submódulo antes de que responda. */
  private carga: Subscription | null = null;
  private readonly destruir$ = new Subject<void>();
  /** Quita del ScrollDispatcher el contenedor con scroll de la página (ver registrarContenedorConScroll). */
  private quitarContenedorConScroll: () => void = () => {};

  constructor(
    private ruta: ActivatedRoute,
    private router: Router,
    private servicio: IniciativaService,
    private notificaciones: NotificacionesIniciativaService,
    private dialogo: MatDialog,
    private gestor: GestorDocumentalService,
    private elemento: ElementRef<HTMLElement>,
    private despachadorScroll: ScrollDispatcher,
    private zona: NgZone,
  ) {}

  async ngOnInit(): Promise<void> {
    // Las listas (catálogos, selects) siguen a su campo al bajar por el formulario.
    this.quitarContenedorConScroll = registrarContenedorConScroll(this.elemento.nativeElement, this.despachadorScroll, this.zona);
    this.usuario = (await this.servicio.actor().toPromise()).usuario;
    // La misma instancia se reutiliza al pasar al submódulo anterior o siguiente.
    this.ruta.paramMap.pipe(takeUntil(this.destruir$)).subscribe((parametros) => {
      this.iniciativaId = parametros.get('id');
      this.clave = parametros.get('clave');
      this.cargar();
    });
  }

  ngOnDestroy(): void {
    this.quitarContenedorConScroll();
    if (this.carga) {
      this.carga.unsubscribe();
    }
    this.destruir$.next();
    this.destruir$.complete();
  }

  /** El submódulo en el resumen: trae lo que el usuario hace con él (formular, revisar o consultar). */
  get enResumen(): ResumenSubmodulo | null {
    return (this.resumen && submodulosDeResumen(this.resumen).find((s) => s.clave === this.clave)) || null;
  }

  get puedeEditar(): boolean {
    return !!this.enResumen && this.enResumen.accion === 'formular';
  }

  /** Tendría algo que hacer, pero hoy no hay fechas habilitadas para la unidad de la iniciativa. */
  get fueraDeFechas(): boolean {
    return !!this.resumen && this.resumen.fuera_de_fechas;
  }

  get puedeRevisar(): boolean {
    return !!this.enResumen && this.enResumen.accion === 'revisar';
  }

  /** Revisa como OAP, así que da el veredicto del submódulo; el Jefe solo observa. */
  get daVeredicto(): boolean {
    return this.puedeRevisar && this.resumen.permisos.aprobar_submodulos;
  }

  /** Veredicto que ya tiene el submódulo; null si aún no tiene (Formulado). */
  get veredictoActual(): Veredicto | null {
    return this.submodulo ? veredictoDe(this.submodulo.estado.codigo_abreviacion) : null;
  }

  /** Puede escribir observaciones: el Jefe y la OAP cuando revisan; la unidad solo las lee. */
  get puedePublicar(): boolean {
    return this.puedeRevisar && this.resumen.permisos.observar;
  }

  /**
   * Escribe desde el botón Observaciones. El Jefe sí; la OAP escribe solo con el veredicto «Con
   * observaciones», que pasa por la confirmación del último veredicto, y desde el botón solo lee.
   */
  get publicaDesdeObservaciones(): boolean {
    return this.puedePublicar && !this.daVeredicto;
  }

  /** El submódulo tiene observaciones que la unidad debe atender. */
  get conObservaciones(): boolean {
    return !!this.submodulo && this.submodulo.estado.codigo_abreviacion === ESTADO_SUBMODULO_CON_OBSERVACIONES;
  }

  /** Por qué está en solo lectura (fuera de fechas se avisa aparte). */
  get motivoSoloLectura(): string {
    const aprobado = !!this.submodulo && this.submodulo.estado.codigo_abreviacion === ESTADO_SUBMODULO_APROBADO;
    if (aprobado && this.resumen && this.resumen.permisos.editar) {
      return 'el submódulo está aprobado';
    }
    return this.resumen ? `la iniciativa está «${this.resumen.estado.nombre}»` : '';
  }

  get claveActual(): string {
    return this.clave;
  }

  get anterior(): ResumenSubmodulo | null {
    return this.vecina(-1);
  }

  get siguiente(): ResumenSubmodulo | null {
    return this.vecina(1);
  }

  /** Corre el botón Guardar o el veredicto de lo que está en pantalla. */
  get guardando(): boolean {
    return !!this.pantalla && this.pantalla.guardando;
  }

  /** Hay un guardado automático en curso (tras adjuntar, quitar o eliminar un documento). */
  get guardandoDocumentos(): boolean {
    return !!this.pantalla && this.pantalla.cola.ocupado;
  }

  async guardar(): Promise<void> {
    const pantalla = this.pantalla;
    if (!pantalla || pantalla.guardando || pantalla.cola.ocupado || !(await this.confirmarDependientes())) {
      return;
    }
    pantalla.guardando = true;
    this.servicio.guardarSubmodulo(pantalla.iniciativaId, pantalla.clave, pantalla.version, pantalla.datos).subscribe(
      (vista) => {
        pantalla.guardando = false;
        const enPantalla = this.pantalla === pantalla;
        if (pantalla.guardarTrasGuardar) {
          // Mientras se guardaba se adjuntó, quitó o eliminó un documento: los datos ya lo tienen, así
          // que se conservan y se guardan otra vez con la versión nueva.
          pantalla.guardarTrasGuardar = false;
          this.aplicarSinTocarDatos(pantalla, vista);
          pantalla.cola.pedir();
        } else if (enPantalla) {
          this.mostrar(vista);
        } else {
          this.aplicarSinTocarDatos(pantalla, vista);
        }
        if (!enPantalla) {
          // Ya está en otro submódulo: el resultado se ve en el menú, sin aviso encima de lo que ve ahora.
          return;
        }
        const pendientes = vista.errores.length;
        Swal.fire(
          pendientes
            ? { icon: 'warning', title: 'Guardado con pendientes', text: `El submódulo quedó «${vista.estado.nombre}». Revise los ${pendientes} puntos señalados.` }
            : { icon: 'success', title: 'Submódulo formulado', timer: 2000, showConfirmButton: false },
        );
      },
      (error) => {
        pantalla.guardando = false;
        pantalla.guardarTrasGuardar = false;
        this.manejarErrorDeEscritura(pantalla, error);
      },
    );
  }

  /**
   * Veredicto de la OAP desde el seleccionable. El grupo vuelve al veredicto que tiene el
   * submódulo: cambia solo cuando el mid lo confirma (si se cancela, no queda marcado otro).
   * Responde al clic de cada opción, también de la ya marcada: «Con observaciones» sobre un
   * submódulo que ya lo está abre el modal para agregar otra observación.
   */
  async elegirVeredicto(veredicto: Veredicto, grupo: MatButtonToggleGroup): Promise<void> {
    grupo.value = this.veredictoActual;
    if (veredicto === this.veredictoActual && veredicto === 'aprobado') {
      return;
    }
    if (!(await this.confirmarUltimoVeredicto(veredicto))) {
      return;
    }
    if (veredicto === 'con_observaciones') {
      this.abrirObservaciones(true);
      return;
    }
    this.aprobar();
  }

  /** Veredicto «Aprobado» de la OAP. */
  private aprobar(): void {
    const pantalla = this.pantalla;
    const resumen = this.resumen;
    pantalla.guardando = true;
    this.servicio.aprobarSubmodulo(pantalla.iniciativaId, pantalla.clave, pantalla.version).subscribe(
      (vista) => {
        pantalla.guardando = false;
        const enPantalla = this.pantalla === pantalla;
        if (enPantalla) {
          this.mostrar(vista);
        } else {
          this.aplicarSinTocarDatos(pantalla, vista);
        }
        if (vista.estado_iniciativa) {
          this.trasCambioDeEstado(resumen, vista.estado_iniciativa);
          return;
        }
        if (enPantalla) {
          Swal.fire({ icon: 'success', title: 'Submódulo aprobado', timer: 2000, showConfirmButton: false });
        }
      },
      (error) => {
        pantalla.guardando = false;
        this.manejarErrorDeEscritura(pantalla, error);
      },
    );
  }

  /** Botón Observaciones y aviso «Ver observaciones». */
  verObservaciones(): void {
    this.abrirObservaciones(this.publicaDesdeObservaciones);
  }

  /**
   * Abre el modal de observaciones: se leen todas y, con publicar, se escriben nuevas. Cada
   * publicación deja el submódulo «Con observaciones» de una vez y con otra versión. Si la
   * observación es el último veredicto de la OAP, el modal se cierra y la iniciativa se recarga.
   */
  private abrirObservaciones(publicar: boolean): void {
    const datos: DatosObservaciones = {
      iniciativaId: this.iniciativaId,
      clave: this.clave,
      nombreSubmodulo: this.nodo.nombre,
      observaciones: this.submodulo.observaciones,
      usuario: this.usuario,
      puedePublicar: publicar,
    };
    const modal = this.dialogo.open(ObservacionesSubmoduloIniciativaComponent, { width: '760px', maxWidth: '95vw', data: datos });
    modal.componentInstance.publicada.pipe(takeUntil(modal.afterClosed())).subscribe((vista: SubmoduloVista) => {
      this.aplicarObservaciones(vista);
      if (vista.estado_iniciativa) {
        modal.close();
        this.trasCambioDeEstado(this.resumen, vista.estado_iniciativa);
      }
    });
  }

  /** Antes del último veredicto, avisa qué pasará con la iniciativa y pide confirmarlo. */
  private async confirmarUltimoVeredicto(veredicto: Veredicto): Promise<boolean> {
    const destino = estadoTrasVeredicto(this.resumen, this.clave, veredicto);
    if (!destino) {
      return true;
    }
    const aprobada = destino === ESTADO_INICIATIVA_APROBADA;
    const respuesta = await Swal.fire({
      title: aprobada ? '¿Aprobar la iniciativa?' : '¿Devolver la iniciativa a la unidad?',
      text: aprobada
        ? 'Es el último submódulo por revisar: al aprobarlo, la iniciativa queda aprobada.'
        : 'Es el último submódulo por revisar: al publicar la observación, la iniciativa vuelve a la unidad para corregirla.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: aprobada ? 'Sí, aprobar' : 'Sí, continuar',
      cancelButtonText: 'Cancelar',
    });
    return respuesta.isConfirmed;
  }

  /**
   * Si el submódulo tiene dependientes aprobados, avisa antes de guardar: los aprobados no se
   * vuelven a validar, y quien revisa decide si los observa de nuevo. Los demás dependientes se
   * revalidan solos al guardar, así que no hace falta avisar por ellos.
   */
  private async confirmarDependientes(): Promise<boolean> {
    const dependientes = dependientesDe(this.resumen, this.clave);
    const aprobados = dependientes.filter(estaAprobado);
    if (aprobados.length === 0) {
      return true;
    }
    const nombres = (lista: ResumenSubmodulo[]) => lista.map((s) => `«${s.nombre}»`).join(', ');
    const respuesta = await Swal.fire({
      title: 'Otros submódulos usan esta información',
      html:
        `<p>${nombres(dependientes)} ${dependientes.length === 1 ? 'toma' : 'toman'} datos de «${this.nodo.nombre}».</p>` +
        `<p>${nombres(aprobados)} ${aprobados.length === 1 ? 'está aprobado y no se vuelve' : 'están aprobados y no se vuelven'} a validar: ` +
        'si su cambio los afecta, quien revise decidirá si los observa de nuevo.</p>',
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
    });
    return respuesta.isConfirmed;
  }

  /**
   * El último veredicto cambió el estado de la iniciativa: se notifica y se recarga con los permisos
   * nuevos. El resumen es el de cuando se dio el veredicto.
   */
  private trasCambioDeEstado(resumen: ResumenIniciativa, estado: Estado): void {
    this.notificaciones.notificar({
      iniciativaId: resumen.id,
      nombre: resumen.nombre,
      dependenciaId: resumen.dependencia_id,
      estado: estado.codigo_abreviacion,
    });
    const titulo = estado.codigo_abreviacion === ESTADO_INICIATIVA_APROBADA ? 'Iniciativa aprobada' : 'Iniciativa devuelta a la unidad';
    Swal.fire({ icon: 'success', title: titulo, confirmButtonText: 'Aceptar' }).then(() => this.cargar());
  }

  irA(submodulo: ResumenSubmodulo): void {
    this.router.navigate([RUTA_INICIATIVAS, this.iniciativaId, 'submodulo', submodulo.clave]);
  }

  /** El nombre de la iniciativa no cabe en las dos líneas del título (termina en «…»). */
  estaCortado(titulo: HTMLElement): boolean {
    return titulo.scrollHeight > titulo.clientHeight + 1;
  }

  volver(): void {
    this.router.navigate([RUTA_INICIATIVAS, this.iniciativaId]);
  }

  private cargar(): void {
    if (this.carga) {
      this.carga.unsubscribe();
    }
    this.cargando = true;
    const mismaIniciativa = !!this.resumen && this.resumen.id === this.iniciativaId;
    // Al pasar al submódulo anterior o siguiente esto corre en medio de la navegación, y
    // pages.component cierra cualquier Swal en cada evento del router: el aviso se abre al terminar.
    setTimeout(() => {
      if (this.cargando) {
        Swal.fire({ title: 'Cargando el submódulo…', allowOutsideClick: false, allowEscapeKey: false, didOpen: () => Swal.showLoading() });
      }
    });
    this.carga = forkJoin({
      resumen: this.servicio.resumen(this.iniciativaId),
      definicion: mismaIniciativa && this.definicion ? of(this.definicion) : this.servicio.definicion(this.iniciativaId),
      submodulo: this.servicio.submodulo(this.iniciativaId, this.clave),
    }).subscribe(
      ({ resumen, definicion, submodulo }) => {
        this.resumen = resumen;
        this.definicion = definicion;
        this.nodo = submodulosDeDefinicion(definicion).find((s) => s.dato.clave === this.clave) || null;
        this.documentos = this.nodo ? estructuraDeDocumentos(this.nodo.hijos) : null;
        this.relacionadas = submodulo.relacionadas || {};
        this.mostrar(submodulo.submodulo);
        this.cargando = false;
        Swal.close();
      },
      (error) => {
        this.cargando = false;
        Swal.fire({ icon: 'error', title: 'Error', text: mensajeDeError(error) });
      },
    );
  }

  /** Arma los datos editables y el contexto del formulario a partir de lo que respondió el servidor. */
  private mostrar(vista: SubmoduloVista): void {
    const pantalla = this.nuevaPantalla(vista);
    this.pantalla = pantalla;
    this.submodulo = vista;
    this.datos = pantalla.datos;
    this.contexto = {
      claveSubmodulo: this.clave,
      datosSubmodulo: this.datos,
      relacionadas: this.relacionadas,
      soloLectura: !this.puedeEditar,
      errores: indexarPorRuta(vista.errores),
      listasEnTabla: LISTAS_EN_TABLA[this.clave] || [],
      gruposEnColumnas: GRUPOS_EN_COLUMNAS[this.clave] || [],
      gruposEnArbol: GRUPOS_EN_ARBOL[this.clave] || [],
      seccionesPlegables: SUBMODULOS_PLEGABLES.includes(this.clave),
      iconosSecciones: ICONOS_SECCIONES[this.clave] || {},
      columnasResumen: COLUMNAS_RESUMEN[this.clave] || {},
      nombreEnCatalogo: (catalogo, codigo) => this.servicio.nombreEnCatalogo(catalogo, codigo),
      subirDocumento: (clave, archivo) => this.subirDocumento(clave, archivo),
      guardarAutomatico: () => this.pedirGuardadoAutomatico(pantalla),
    };
    if (this.nodo) {
      prepararEstructura(this.nodo.hijos, this.datos, this.contexto);
    }
    this.actualizarEstadoEnResumen(pantalla, vista);
  }

  /**
   * La pantalla de lo que respondió el servidor, con su cola de guardados sin aviso. Si el usuario
   * pasa a otro submódulo mientras se guarda, lo pendiente se guarda igual en el de antes.
   */
  private nuevaPantalla(vista: SubmoduloVista): Pantalla {
    const pantalla: Pantalla = {
      iniciativaId: this.iniciativaId,
      clave: this.clave,
      nombre: this.nodo ? this.nodo.nombre : this.clave,
      datos: copiar(vista.datos) || {},
      version: vista.version,
      cola: new GuardadoEnCola(
        () =>
          this.servicio
            .guardarSubmodulo(pantalla.iniciativaId, pantalla.clave, pantalla.version, pantalla.datos)
            .pipe(tap((guardado: SubmoduloVista) => this.aplicarSinTocarDatos(pantalla, guardado))),
        (error) => this.manejarErrorDeEscritura(pantalla, error),
      ),
      guardando: false,
      guardarTrasGuardar: false,
    };
    return pantalla;
  }

  private pedirGuardadoAutomatico(pantalla: Pantalla): void {
    if (pantalla.guardando) {
      pantalla.guardarTrasGuardar = true;
      return;
    }
    pantalla.cola.pedir();
  }

  /**
   * Tras un guardado sin aviso (o uno que respondió cuando ya estaba en otro submódulo) solo
   * cambian la versión, el estado y los pendientes. Los datos de la pantalla se conservan: ya tienen
   * lo guardado y quizá algo más (otro archivo que terminó de subir mientras tanto o un nombre que
   * se está escribiendo).
   */
  private aplicarSinTocarDatos(pantalla: Pantalla, vista: SubmoduloVista): void {
    pantalla.version = vista.version;
    if (this.pantalla === pantalla) {
      this.submodulo = vista;
      this.contexto.errores = indexarPorRuta(vista.errores);
    }
    this.actualizarEstadoEnResumen(pantalla, vista);
  }

  /**
   * Tras publicar una observación cambian el historial, el estado y la versión, que es con la que
   * sale el próximo veredicto; los datos del formulario se conservan.
   */
  private aplicarObservaciones(vista: SubmoduloVista): void {
    this.pantalla.version = vista.version;
    this.submodulo = { ...this.submodulo, estado: vista.estado, observaciones: vista.observaciones, version: vista.version };
    this.actualizarEstadoEnResumen(this.pantalla, vista);
  }

  /** El estado del submódulo en el menú, también si el usuario ya pasó a otro de la misma iniciativa. */
  private actualizarEstadoEnResumen(pantalla: Pantalla, vista: SubmoduloVista): void {
    if (!this.resumen || this.resumen.id !== pantalla.iniciativaId) {
      return;
    }
    const enResumen = submodulosDeResumen(this.resumen).find((s) => s.clave === pantalla.clave);
    if (enResumen) {
      enResumen.estado = vista.estado;
      enResumen.observaciones = vista.observaciones.length;
    }
  }

  /** En pantalla, con 409 ofrece recargar; si ya está en otro submódulo, dice cuál no se guardó. */
  private manejarErrorDeEscritura(pantalla: Pantalla, error: any): void {
    if (this.pantalla !== pantalla) {
      Swal.fire({ icon: 'error', title: `No se guardó el último cambio de ${pantalla.nombre}`, text: mensajeDeError(error) });
      return;
    }
    if (error && error.status === HTTP_CONFLICTO) {
      Swal.fire({ icon: 'warning', title: 'No se guardó', text: mensajeDeError(error), confirmButtonText: 'Recargar' }).then(() =>
        this.cargar(),
      );
      return;
    }
    Swal.fire({ icon: 'error', title: 'No se guardó', text: mensajeDeError(error) });
  }

  /** Pasa el archivo a base64 y lo sube por el mid; responde la referencia. */
  private subirDocumento(clave: string, archivo: File): Observable<ReferenciaDocumento> {
    return from(this.gestor.fileToBase64(archivo)).pipe(
      switchMap((base64) =>
        this.servicio.subirDocumento(this.iniciativaId, this.clave, {
          clave,
          nombre: archivo.name,
          archivo: String(base64),
        }),
      ),
    );
  }

  private vecina(desplazamiento: number): ResumenSubmodulo | null {
    const submodulos = this.resumen ? submodulosDeResumen(this.resumen) : [];
    const posicion = submodulos.findIndex((s) => s.clave === this.clave);
    return posicion < 0 ? null : submodulos[posicion + desplazamiento] || null;
  }
}
