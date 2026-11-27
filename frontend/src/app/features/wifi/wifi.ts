
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    OnInit,
    computed,
    effect,
    inject,
    signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { StoreService } from '../../core/store.service';

interface WifiNetwork {
    ssid: string;
    security: 'SECURED' | 'OPEN' | string;
    signal_dbm: number | null;
    level: 'good' | 'medium' | 'low' | 'disconnected' | string;
}

interface CurrentWifi {
    ssid: string | null;
    signal_dbm: number | null;
    level: string;
}

@Component({
    selector: 'app-wifi',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './wifi.html',
    styleUrl: './wifi.css',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class WifiScreen implements OnInit {

    private readonly api = inject(ApiService);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);

    readonly store = inject(StoreService);

    // =========================================
    // GEMINI HEADER - LIVE CLOCK WITH SECONDS
    // =========================================

    readonly currentTime = signal(new Date());

    readonly timeText = computed(() =>
        this.currentTime().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
        })
    );

    readonly dateText = computed(() =>
        this.currentTime().toLocaleDateString('en-IN', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        })
    );

    // =========================================
    // HEADER WI-FI STATUS
    // =========================================

    readonly wifiLevel = computed(() => {
        const level = this.store.status()?.wifi?.level;

        if (level === 'good') {
            return 'good';
        }

        if (level === 'medium') {
            return 'medium';
        }

        if (level === 'low') {
            return 'low';
        }

        return 'unknown';
    });

    // =========================================
    // EXISTING WI-FI STATE
    // =========================================

    readonly networks = signal<WifiNetwork[]>([]);
    readonly currentWifi = signal<CurrentWifi | null>(null);

    readonly scanning = signal(false);
    readonly loading = signal(true);

    readonly selectedNetwork = signal<WifiNetwork | null>(null);

    readonly password = signal('');
    readonly passwordVisible = signal(false);
    readonly keyboardVisible = signal(false);

    readonly keyboardShift = signal(false);
    readonly keyboardSymbols = signal(false);

    readonly connectingSsid = signal<string | null>(null);

    readonly popupMessage = signal('');

    readonly popupType =
        signal<'success' | 'error' | 'info'>('info');

    readonly resultPopup = signal(false);

    // =========================================
    // CONSTRUCTOR
    // =========================================

    constructor() {

        // LIVE CLOCK
        // Update the signal every second.

        const timer = setInterval(() => {
            this.currentTime.set(new Date());
        }, 1000);

        // Stop the timer when this page is destroyed.

        this.destroyRef.onDestroy(() => {
            clearInterval(timer);
        });

        // =====================================
        // WI-FI CONNECTION RESULT LISTENER
        // =====================================

        effect(() => {

            const result = this.store.lastWifiResult();
            const pendingSsid = this.connectingSsid();

            if (
                !result ||
                !pendingSsid ||
                result.ssid !== pendingSsid
            ) {
                return;
            }

            this.connectingSsid.set(null);
            this.selectedNetwork.set(null);

            this.keyboardVisible.set(false);
            this.password.set('');

            if (result.ok) {

                this.popupType.set('success');

                this.popupMessage.set(
                    `Connected successfully to ${result.ssid}`
                );

                void this.loadNetworks();

            } else {

                this.popupType.set('error');

                this.popupMessage.set(
                    `Could not connect to ${result.ssid}. Please check the password or network.`
                );
            }

            this.resultPopup.set(true);
        });
    }

    // =========================================
    // HEADER NAVIGATION
    // =========================================

    openWifi(): void {
        void this.router.navigate(['/wifi']);
    }

    openSettings(): void {
        void this.router.navigate(['/pin/settings']);
    }

    openMaintenance(): void {
        void this.router.navigate([
            '/settings/maintenance'
        ]);
    }

    // =========================================
    // INITIALIZATION
    // =========================================

    ngOnInit(): void {
        void this.loadNetworks();
    }

    // =========================================
    // LOAD WI-FI NETWORKS
    // =========================================

    async loadNetworks(): Promise<void> {

        this.scanning.set(true);
        this.loading.set(true);

        try {

            const response =
                await this.api.wifiNetworks();

            this.networks.set(
                response?.networks ?? []
            );

            this.currentWifi.set(
                response?.current ?? null
            );

        } catch (error) {

            console.error(
                'Wi-Fi scan failed:',
                error
            );

            this.popupType.set('error');

            this.popupMessage.set(
                'Unable to scan Wi-Fi networks. Check the connection to the machine.'
            );

            this.resultPopup.set(true);

        } finally {

            this.scanning.set(false);
            this.loading.set(false);
        }
    }

    // =========================================
    // SELECT NETWORK
    // =========================================

    selectNetwork(network: WifiNetwork): void {

        if (this.connectingSsid()) {
            return;
        }

        this.selectedNetwork.set(network);

        this.password.set('');
        this.passwordVisible.set(false);
        this.keyboardVisible.set(false);

        this.keyboardShift.set(false);
        this.keyboardSymbols.set(false);

        // Open network: password not required.

        if (network.security === 'OPEN') {

            void this.startConnection(
                network,
                null
            );
        }
    }

    // =========================================
    // CONNECT PROTECTED NETWORK
    // =========================================

    async connectProtectedNetwork(): Promise<void> {

        const network = this.selectedNetwork();

        if (!network) {
            return;
        }

        if (!this.password()) {

            this.popupType.set('error');

            this.popupMessage.set(
                'Please enter the Wi-Fi password.'
            );

            this.resultPopup.set(true);

            return;
        }

        this.keyboardVisible.set(false);

        await this.startConnection(
            network,
            this.password()
        );
    }

    // =========================================
    // START WI-FI CONNECTION
    // =========================================

    private async startConnection(
        network: WifiNetwork,
        password: string | null
    ): Promise<void> {

        if (this.connectingSsid()) {
            return;
        }

        // Clear the previous connection result.

        this.store.lastWifiResult.set(null);

        this.connectingSsid.set(network.ssid);

        this.keyboardVisible.set(false);
        this.resultPopup.set(false);

        try {

            await this.api.wifiConnect(
                network.ssid,
                password
            );

        } catch (error) {

            console.error(
                'Wi-Fi connection request failed:',
                error
            );

            this.connectingSsid.set(null);

            this.popupType.set('error');

            this.popupMessage.set(
                `Could not start the connection to ${network.ssid}.`
            );

            this.resultPopup.set(true);
        }
    }

    // =========================================
    // PASSWORD POPUP
    // =========================================

    cancelPasswordPopup(): void {

        this.selectedNetwork.set(null);

        this.password.set('');
        this.keyboardVisible.set(false);
    }

    // =========================================
    // RESULT POPUP
    // =========================================

    closeResultPopup(): void {

        this.resultPopup.set(false);
    }

    // =========================================
    // ON-SCREEN KEYBOARD
    // =========================================

    addKey(key: string): void {

        if (key === 'BACKSPACE') {

            this.password.update(
                value => value.slice(0, -1)
            );

            return;
        }

        if (key === 'SPACE') {

            this.password.update(
                value => value + ' '
            );

            return;
        }

        if (key === 'DONE') {

            this.keyboardVisible.set(false);

            return;
        }

        if (key === 'SHIFT') {

            this.keyboardShift.update(
                value => !value
            );

            return;
        }

        if (key === 'SYMBOLS') {

            this.keyboardSymbols.update(
                value => !value
            );

            return;
        }

        this.password.update(
            value => value + key
        );
    }

    // =========================================
    // SIGNAL DISPLAY
    // =========================================

    signalClass(
        level: string | null | undefined
    ): string {

        switch (level) {

            case 'good':
                return 'signal-good';

            case 'medium':
                return 'signal-medium';

            case 'low':
                return 'signal-low';

            default:
                return 'signal-off';
        }
    }

    signalText(
        level: string | null | undefined
    ): string {

        switch (level) {

            case 'good':
                return 'Excellent';

            case 'medium':
                return 'Good';

            case 'low':
                return 'Weak';

            default:
                return 'Unavailable';
        }
    }

    isConnectedNetwork(ssid: string): boolean {

        return this.currentWifi()?.ssid === ssid;
    }

    // =========================================
    // BACK TO HOME
    // =========================================

    goBack(): void {

        void this.router.navigate(['/']);
    }
}
