import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { CanActivateFn, Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { AppStore } from './core/state/app.store';

// Every page but the two you see before signing in.
const signedIn: CanActivateFn = async () => {
  const app = inject(AppStore);
  const router = inject(Router);
  await app.signInFromAddress();
  return (await app.signedIn()) || router.parseUrl('/login');
};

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

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideHttpClient(), provideRouter(routes, withComponentInputBinding())],
};
