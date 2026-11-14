
import { Routes } from '@angular/router';
import { requireLogin } from './core/guards';

const ph = (title: string, backTo = '/settings', note?: string) =>
({
  loadComponent: () =>
    import('./features/settings/placeholder').then(m => m.Placeholder),
  data: { title, backTo, ...(note ? { note } : {}) }
});

const menu = (title: string, back: string, items: { label: string; path: string }[]) =>
({
  loadComponent: () =>
    import('./features/settings/menu').then(m => m.Menu),
  data: { title, back, items }
});

/** Mirrors the Kivy navigation (requirements, Modules tab). Everything but Home is lazy-loaded. */
export const routes: Routes = [

  // HOME
  {
    path: '',
    loadComponent: () =>
      import('./features/home/home').then(m => m.Home)
  },

  // WI-FI
  {
    path: 'wifi',
    loadComponent: () =>
      import('./features/wifi/wifi').then(m => m.WifiScreen)
  },

  // ORDER
  {
    path: 'order/strength',
    loadComponent: () =>
      import('./features/order/strength').then(m => m.StrengthScreen)
  },
  {
    path: 'order/payment',
    loadComponent: () =>
      import('./features/order/payment').then(m => m.PaymentScreen)
  },
  {
    path: 'order/dispensing',
    loadComponent: () =>
      import('./features/order/dispensing').then(m => m.DispensingScreen)
  },
  {
    path: 'order/result',
    loadComponent: () =>
      import('./features/order/result').then(m => m.ResultScreen)
  },

  // STATS
  {
    path: 'stats',
    loadComponent: () =>
      import('./features/stats/stats').then(m => m.Stats)
  },

  // PIN
  {
    path: 'pin/:purpose',
    loadComponent: () =>
      import('./features/pin/pin').then(m => m.PinScreen)
  },

  // SETTINGS
  {
    path: 'settings',
    canActivate: [requireLogin],
    children: [
      {
        path: '',
        ...menu('Settings', '/stats', [
          { label: 'Coffee', path: '/settings/coffee' },
          { label: 'Black coffee', path: '/settings/black-coffee' },
          { label: 'Milk', path: '/settings/milk' },
          { label: 'Hot water', path: '/settings/hot-water' },
          { label: 'Factory settings', path: '/settings/factory' },
          { label: 'Maintenance', path: '/settings/maintenance' },
          { label: 'General settings', path: '/settings/general' }
        ])
      },
      { path: 'coffee', ...ph('Coffee settings') },
      { path: 'black-coffee', ...ph('Black coffee settings') },
      { path: 'milk', ...ph('Milk settings') },
      { path: 'hot-water', ...ph('Hot water settings') },
      {
        path: 'factory',
        ...menu('Factory settings', '/settings', [
          { label: 'Set time', path: '/settings/factory/time' },
          { label: 'Set temp', path: '/settings/factory/temp' },
          { label: 'Set mode', path: '/pin/payment' }
        ])
      },
      { path: 'factory/time', ...ph('Set time', '/settings/factory') },
      { path: 'factory/temp', ...ph('Set temp', '/settings/factory') },
      { path: 'factory/mode', ...ph('Set mode (payment)', '/settings/factory') },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance').then(m => m.Maintenance)
      },
      {
        path: 'general',
        ...ph(
          'General settings',
          '/settings',
          'Pending myfloatlayout.kv: contents and calibration not yet specified.'
        )
      }
    ]
  },

  // UNKNOWN ROUTES
  { path: '**', redirectTo: '' }
];
