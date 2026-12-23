import { Injectable, inject } from "@angular/core";
import { defer, type Observable } from "rxjs";
import { Api, errorMessage } from "./api";

/** `Api` as observables, for the stores of `features/`: a request starts when somebody subscribes. */
@Injectable({ providedIn: "root" })
export class ApiClient {
  private readonly api = inject(Api);

  get<T>(path: string): Observable<T> {
    return defer(() => this.api.get<T>(path));
  }

  post<T>(path: string, body: unknown = {}): Observable<T> {
    return defer(() =>
      body instanceof Blob ? this.api.upload<T>("POST", path, body) : this.api.post<T>(path, body),
    );
  }

  put<T>(path: string, body: unknown = {}): Observable<T> {
    return defer(() =>
      body instanceof Blob ? this.api.upload<T>("PUT", path, body) : this.api.put<T>(path, body),
    );
  }

  delete<T = void>(path: string): Observable<T> {
    return defer(() => this.api.delete<T>(path));
  }
}

export const apiErrorMessage = errorMessage;
