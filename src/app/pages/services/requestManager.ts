import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, map, mergeMap } from 'rxjs/operators';
import { HttpErrorManager } from './errorManager';
import { BehaviorSubject } from 'rxjs';
import { retry } from 'rxjs/operators';

/**
 * This class manage the http connections with internal REST services. Use the response format {
 *  Code: 'xxxxx',
 *  Body: 'Some Data' (this element is returned if the request is success)
 *  ...
 * }
 */
@Injectable({
  providedIn: 'root',
})
export class RequestManager {
  /** Emite una vez a quien se suscribe y no completa: cada petición sale al suscribirse a ella. */
  private readonly disparo$ = new BehaviorSubject<void>(undefined);

  constructor(private http: HttpClient, private errManager: HttpErrorManager) {}

  /**
   * Encabezados con el token guardado en el momento de la petición. Se leen en cada una porque, al
   * volver del inicio de sesión, este servicio se crea antes de que el token quede guardado.
   */
  private opciones() {
    const access_token = localStorage.getItem('access_token');
    if (!access_token) {
      return {};
    }
    return {
      headers: new HttpHeaders({
        Accept: 'application/json',
        Authorization: `Bearer ${access_token}`,
      }),
    };
  }

  /**
   * Perform a GET http request
   *
   * @param path service's path from environment end-point
   * @param endpoint service's end-point
   * @param params (an Key, Value object with que query params for the request)
   * @returns Observable<any>
   */
  get(path, endpoint) {
    return this.disparo$.pipe(
      mergeMap(() => {
        return this.http.get<any>(`${path}${endpoint}`, this.opciones()).pipe(
          map(
            (res: any) => {
              if (res.hasOwnProperty('Body')) {
                return res.Body;
              } else {
                return res;
              }
            },
          ),
          retry(2),
          catchError(this.errManager.handleError.bind(this)),
        );
      })
    )
  }

  /**
   * Perform a POST http request
   * 
   * @param path service's path from environment end-point
   * @param endpoint service's end-point
   * @param element data to send as JSON
   * @returns Observable<any>
   */
  post(path, endpoint, element) {
    return this.disparo$.pipe(
      mergeMap(() => {
        return this.http.post<any>(`${path}${endpoint}`, element, this.opciones()).pipe(
          catchError(this.errManager.handleError)
        )
      })
    )
  }

  /**
   * Perform a PUT http request
   *
   * @param path service's path from environment end-point
   * @param endpoint service's end-point
   * @param element data to send as JSON, With the id to UPDATE
   * @returns Observable<any>
   */
  put(path, endpoint, element, id) {
    return this.disparo$.pipe(
      mergeMap(() => {
        return this.http.put<any>(`${path}${endpoint}/${id}`, element, this.opciones()).pipe(
          catchError(this.errManager.handleError),
        );
      })
    )
  }

  /**
   * Perform a DELETE http request
   *
   * @param path service's path from environment end-point
   * @param endpoint service's end-point
   * @param id element's id for remove
   * @returns Observable<any>
   */
  delete(path, endpoint, id) {
    return this.disparo$.pipe(
      mergeMap(() => {
        return this.http.delete<any>(`${path}${endpoint}/${id}`, this.opciones()).pipe(
          catchError(this.errManager.handleError),
        );
      })
    )
  }
};
