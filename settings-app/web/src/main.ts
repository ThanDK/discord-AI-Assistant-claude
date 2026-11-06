import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app';
import { appConfig } from './app/app.config';
import { takeKeyFromAddress } from './app/core/state/address';
import { applySavedTheme } from './app/core/ui/theme';

applySavedTheme();
takeKeyFromAddress();
// settings.cmd opens the app with its key after the #: on a page already open, only a reload reads it.
window.addEventListener('hashchange', () => {
  if (/k=/.test(window.location.hash)) window.location.reload();
});
bootstrapApplication(AppComponent, appConfig).catch(err => console.error(err));
