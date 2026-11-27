
import { Routes } from '@angular/router';
import { requireLogin } from './core/guards';

const menu = (
  title: string,
  back: string,
  items: { label: string; path: string }[]
) => ({
  loadComponent: () =>
    import('./features/settings/menu')
      .then(m => m.Menu),

  data: {
    title,
    back,
    items
  }
});

export const routes: Routes = [

  // HOME
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/home/home')
        .then(m => m.Home)
  },

  // WI-FI
  {
    path: 'wifi',
    loadComponent: () =>
      import('./features/wifi/wifi')
        .then(m => m.WifiScreen)
  },

  // ORDER
  {
    path: 'order/strength',
    loadComponent: () =>
      import('./features/order/strength')
        .then(m => m.StrengthScreen)
  },

  {
    path: 'order/payment',
    loadComponent: () =>
      import('./features/order/payment')
        .then(m => m.PaymentScreen)
  },

  {
    path: 'order/dispensing',
    loadComponent: () =>
      import('./features/order/dispensing')
        .then(m => m.DispensingScreen)
  },

  {
    path: 'order/result',
    loadComponent: () =>
      import('./features/order/result')
        .then(m => m.ResultScreen)
  },

  // MACHINE STATISTICS
  {
    path: 'stats',
    loadComponent: () =>
      import('./features/stats/stats')
        .then(m => m.Stats)
  },

  // PIN AUTHENTICATION
  {
    path: 'pin/:purpose',
    loadComponent: () =>
      import('./features/pin/pin')
        .then(m => m.PinScreen)
  },

  // SALES LOG
  {
    path: 'payment-log',
    loadComponent: () =>
      import('./features/maintenance/payment-log')
        .then(m => m.PaymentLog)
  },

  // PASSWORD-PROTECTED SETTINGS
  {
    path: 'settings',
    canActivate: [requireLogin],

    children: [

      // MAIN MENU
      {
        path: '',
        pathMatch: 'full',

        ...menu('Settings', '/', [
          {
            label: 'Coffee',
            path: '/settings/coffee'
          },
          {
            label: 'Black Coffee',
            path: '/settings/black-coffee'
          },
          {
            label: 'Milk',
            path: '/settings/milk_page'
          },
          {
            label: 'Hot Water',
            path: '/settings/hot-water'
          },
          {
            label: 'Factory Settings',
            path: '/settings/factory'
          },
          {
            label: 'General Settings',
            path: '/settings/general'
          },
          {
            label: 'Wi-Fi',
            path: '/wifi'
          },
          {
            label: 'Maintenance',
            path: '/settings/maintenance'
          },
          {
            label: 'Machine Statistics',
            path: '/stats'
          }
        ])
      },

      // COFFEE
      {
        path: 'coffee',
        loadComponent: () =>
          import('./features/settings/coffee_page')
            .then(m => m.CoffeeSettings)
      },

      // BLACK COFFEE
      {
        path: 'black-coffee',
        loadComponent: () =>
          import('./features/settings/black-coffee_page')
            .then(m => m.BlackCoffeeSettings)
      },

      // MILK
      {
        path: 'milk_page',
        loadComponent: () =>
          import('./features/settings/milk_page')
            .then(m => m.MilkSettings)
      },

      // HOT WATER
      {
        path: 'hot-water',
        loadComponent: () =>
          import('./features/settings/hot-water_page')
            .then(m => m.HotWaterSettings)
      },

      // NEW FACTORY RESET PAGE
      {
        path: 'factory',
        pathMatch: 'full',

        loadComponent: () =>
          import('./features/settings/factory-setting_page')
            .then(m => m.FactoryReset)
      },

      // OLD FACTORY URLS
      // REDIRECT BACK TO FACTORY RESET PAGE
      {
        path: 'factory/time',
        pathMatch: 'full',
        redirectTo: '/settings/factory'
      },

      {
        path: 'factory/temp',
        pathMatch: 'full',
        redirectTo: '/settings/factory'
      },

      {
        path: 'factory/mode',
        pathMatch: 'full',
        redirectTo: '/settings/factory'
      },

      // GENERAL SETTINGS
      {
        path: 'general',
        loadComponent: () =>
          import('./features/settings/general-settings_page')
            .then(m => m.GeneralSettings)
      },

      // MAINTENANCE INSIDE SETTINGS
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance')
            .then(m => m.Maintenance)
      },

      // LIVE SENSORS
      {
        path: 'live-sensors',
        loadComponent: () =>
          import('./features/settings/live-sensors')
            .then(m => m.LiveSensors)
      }

    ]
  },

  // DIRECT MAINTENANCE FROM HOME
  {
    path: 'maintenance',
    canActivate: [requireLogin],

    loadComponent: () =>
      import('./features/maintenance/maintenance')
        .then(m => m.Maintenance)
  },

  // UNKNOWN ROUTES
  {
    path: '**',
    redirectTo: ''
  }

];
