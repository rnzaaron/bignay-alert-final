import { HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

const csrfInterceptor: HttpInterceptorFn = (req, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    const csrf = document.cookie
      .split('; ')
      .find((item) => item.startsWith('csrftoken='))
      ?.split('=')[1];
    if (csrf) {
      req = req.clone({ setHeaders: { 'X-CSRFToken': decodeURIComponent(csrf) } });
    }
  }
  return next(req);
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch(), withInterceptors([csrfInterceptor])),
  ],
};
