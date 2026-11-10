import { LocationStrategy } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { CanActivateFn, NavigationError, PreloadAllModules, Router, Routes, provideRouter, withComponentInputBinding, withEnabledBlockingInitialNavigation, withNavigationErrorHandler, withPreloading } from '@angular/router';
import { AppStore } from './core/state/app.store';

// Every page but the two you see before signing in.
const signedIn: CanActivateFn = async () => {
  const app = inject(AppStore);
  const router = inject(Router);
  return (await app.open()) || router.parseUrl('/login');
};

// A tab opened before a deploy asks for page files the new copy no longer has (angular.dev, service worker
// devops). Load that page fresh instead of leaving a menu item that does nothing. Once per address a
// minute, so a file that is really gone cannot reload for ever.
function reloadOnMissingPage(e: NavigationError): void {
  const why = String((e.error as Error | undefined)?.message ?? e.error);
  if (!/dynamically imported module|Importing a module script failed/i.test(why)) return;
  const target = inject(LocationStrategy).prepareExternalUrl(e.url);
  try {
    const key = `reloaded ${target}`;
    if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  window.location.assign(target);
}

const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/login/login-page').then(m => m.LoginPage) },
  { path: 'link', loadComponent: () => import('./features/login/link-page').then(m => m.LinkPage) },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: 'overview', loadComponent: () => import('./features/overview/overview-page').then(m => m.OverviewPage) },
      { path: 'bot', loadComponent: () => import('./features/bot/bot-page').then(m => m.BotPage) },
      { path: 'workspaces', loadComponent: () => import('./features/workspaces/workspaces-page').then(m => m.WorkspacesPage) },
      { path: 'usage', loadComponent: () => import('./features/usage/usage-page').then(m => m.UsagePage) },
      { path: 'people', loadComponent: () => import('./features/people/people-page').then(m => m.PeoplePage) },
      { path: 'roles', loadComponent: () => import('./features/roles/roles-page').then(m => m.RolesPage) },
      { path: 'channels', loadComponent: () => import('./features/channels/channels-page').then(m => m.ChannelsPage) },
      { path: 'permissions', loadComponent: () => import('./features/permissions/permissions-page').then(m => m.PermissionsPage) },
      { path: 'access', loadComponent: () => import('./features/access/access-page').then(m => m.AccessPage) },
      { path: 'logs', loadComponent: () => import('./features/log-pages/logs-page').then(m => m.LogsPage) },
      { path: 'director', loadComponent: () => import('./features/director/director-page').then(m => m.DirectorPage) },
      { path: 'workers', loadComponent: () => import('./features/director/workers-page').then(m => m.WorkersPage) },
      { path: '**', redirectTo: 'overview' },
    ],
  },
];

// The first navigation blocks start-up, so the spinner in index.html stays until the first page can show
// (Angular empties app-root when it makes the root component).
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideHttpClient(), provideRouter(routes, withComponentInputBinding(), withEnabledBlockingInitialNavigation(), withPreloading(PreloadAllModules), withNavigationErrorHandler(reloadOnMissingPage))],
};
