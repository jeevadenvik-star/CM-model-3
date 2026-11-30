import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    OnInit,
    computed,
    effect,
    inject,
    signal,
    untracked
} from '@angular/core';
import { Router } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { StoreService } from '../../core/store.service';

interface WifiNetwork {
    ssid: string;
    security: string;
    signal_dbm: number | null;
    level: string;
}

interface CurrentWifi {
    ssid: string | null;
    signal_dbm: number | null;
    level: string;
}

interface WifiNotice {
    success: boolean;
    title: string;
    message: string;
}

@Component({
    selector: 'app-wifi',
    standalone: true,
    templateUrl: './wifi.html',
    styleUrl: './wifi.css',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class WifiScreen implements OnInit {
    private readonly api = inject(ApiService);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);

    readonly store = inject(StoreService);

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

    readonly wifiLevel = computed(() => {
        const level = this.store.status()?.wifi?.level;

        if (level === 'good' || level === 'medium' || level === 'low') {
            return level;
        }

        return 'unknown';
    });

    readonly networks = signal<WifiNetwork[]>([]);
    readonly currentWifi = signal<CurrentWifi | null>(null);
    readonly scanning = signal(false);
    readonly scanCompleted = signal(false);
    readonly scanError = signal(false);

    readonly selectedNetwork = signal<WifiNetwork | null>(null);
    readonly connectingSsid = signal<string | null>(null);
    readonly notice = signal<WifiNotice | null>(null);

    readonly password = signal('');
    readonly passwordVisible = signal(false);
    readonly keyboardVisible = signal(false);
    readonly keyboardShift = signal(false);
    readonly keyboardSymbols = signal(false);

    readonly numberKeys = Array.from('1234567890');
    readonly shortcutKeys = Array.from('@#$%&*-_+=');

    private readonly letterRows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

    private readonly symbolRows = [
        ['!', '"', "'", ':', ';', '/', '\\', '?', '|', '~'],
        ['(', ')', '[', ']', '{', '}', '<', '>', '^'],
        ['`', ',', '.', '@', '#', '$', '&']
    ];

    readonly keyboardRows = computed(() => {
        if (this.keyboardSymbols()) return this.symbolRows;

        const uppercase = this.keyboardShift();

        return this.letterRows.map(row =>
            Array.from(uppercase ? row.toUpperCase() : row)
        );
    });

    readonly keyboardPasswordText = computed(() => {
        const value = this.password();

        if (!value) return 'Enter your password';
        return this.passwordVisible() ? value : '•'.repeat(Array.from(value).length);
    });

    // Distinguishes a late HTTP failure from a newer connection attempt.
    private attemptId = 0;

    constructor() {
        const timer = setInterval(() => this.currentTime.set(new Date()), 1000);
        this.destroyRef.onDestroy(() => clearInterval(timer));

        effect(() => {
            const result = this.store.lastWifiResult();
            const pending = this.connectingSsid();

            if (pending === null || !result || result.ssid !== pending) return;

            untracked(() => {
                this.connectingSsid.set(null);
                this.cancelPasswordPopup();

                if (result.ok) {
                    this.notice.set({
                        success: true,
                        title: 'Connection Successful',
                        message: `Connected to ${result.ssid}.`
                    });

                    // Refresh the list without replacing the connection result.
                    void this.scanNetworks(false);
                } else {
                    this.notice.set({
                        success: false,
                        title: 'Connection Failed',
                        message: `Could not connect to ${result.ssid}. Check the password or network and try again.`
                    });
                }
            });
        });
    }

    ngOnInit(): void {
        void this.loadNetworks();
    }

    loadNetworks(): Promise<void> {
        return this.scanNetworks(true);
    }

    private async scanNetworks(showErrorPopup: boolean): Promise<void> {
        if (this.scanning() || this.connectingSsid() !== null) return;

        this.scanning.set(true);
        this.scanError.set(false);

        try {
            const response = await this.api.wifiNetworks();
            if (this.destroyRef.destroyed) return;

            this.networks.set(response?.networks ?? []);
            this.currentWifi.set(response?.current ?? null);
            this.scanCompleted.set(true);
        } catch {
            if (this.destroyRef.destroyed) return;

            this.scanError.set(true);

            if (showErrorPopup) {
                this.notice.set({
                    success: false,
                    title: 'Wi-Fi Scan Failed',
                    message: 'Could not scan nearby networks. Check the connection to the machine and try again.'
                });
            }
        } finally {
            if (!this.destroyRef.destroyed) this.scanning.set(false);
        }
    }

    selectNetwork(network: WifiNetwork): void {
        if (this.scanning() || this.connectingSsid() !== null ||
            this.isConnectedNetwork(network.ssid)) {
            return;
        }

        this.cancelPasswordPopup();
        this.notice.set(null);

        if (network.security === 'OPEN') {
            void this.startConnection(network, null);
            return;
        }

        this.selectedNetwork.set(network);
    }

    async connectProtectedNetwork(): Promise<void> {
        const network = this.selectedNetwork();
        const password = this.password();

        if (!network || !password || this.connectingSsid() !== null) return;

        // Spaces are valid password characters. Submit the exact input.
        await this.startConnection(network, password);
    }

    private async startConnection(
        network: WifiNetwork,
        password: string | null
    ): Promise<void> {
        if (this.connectingSsid() !== null) return;

        const attempt = ++this.attemptId;

        this.store.lastWifiResult.set(null);
        this.notice.set(null);
        this.keyboardVisible.set(false);
        this.passwordVisible.set(false);
        this.connectingSsid.set(network.ssid);

        try {
            // The store receives the final connection result from the backend.
            await this.api.wifiConnect(network.ssid, password);
        } catch {
            if (this.destroyRef.destroyed || attempt !== this.attemptId ||
                this.connectingSsid() !== network.ssid) {
                return;
            }

            this.connectingSsid.set(null);
            this.notice.set({
                success: false,
                title: 'Connection Request Failed',
                message: `Could not start the connection to ${network.ssid}.`
            });
        }
    }

    cancelPasswordPopup(): void {
        this.selectedNetwork.set(null);
        this.password.set('');
        this.passwordVisible.set(false);
        this.keyboardVisible.set(false);
        this.keyboardShift.set(false);
        this.keyboardSymbols.set(false);
    }

    closeResultPopup(): void {
        this.notice.set(null);
    }

    openKeyboard(): void {
        if (this.selectedNetwork() && this.connectingSsid() === null) {
            this.keyboardVisible.set(true);
        }
    }

    closeKeyboard(): void {
        this.keyboardVisible.set(false);
    }

    togglePasswordVisibility(): void {
        this.passwordVisible.update(visible => !visible);
    }

    addKey(key: string): void {
        switch (key) {
            case 'BACKSPACE':
                this.password.update(value => Array.from(value).slice(0, -1).join(''));
                return;

            case 'SPACE':
                this.password.update(value => value + ' ');
                return;

            case 'SHIFT':
                this.keyboardShift.update(enabled => !enabled);
                return;

            case 'SYMBOLS':
                this.keyboardSymbols.update(enabled => !enabled);
                return;

            case 'DONE':
                this.closeKeyboard();
                return;

            default:
                this.password.update(value => value + key);
        }
    }

    signalClass(level: string | null | undefined): string {
        switch (level) {
            case 'good': return 'signal-good';
            case 'medium': return 'signal-medium';
            case 'low': return 'signal-low';
            default: return 'signal-off';
        }
    }

    signalText(level: string | null | undefined): string {
        switch (level) {
            case 'good': return 'Excellent';
            case 'medium': return 'Good';
            case 'low': return 'Weak';
            default: return 'Unavailable';
        }
    }

    isConnectedNetwork(ssid: string): boolean {
        return this.currentWifi()?.ssid === ssid;
    }

    openWifi(): void {
        void this.router.navigateByUrl('/wifi');
    }

    openSettings(): void {
        void this.router.navigateByUrl('/pin/settings');
    }

    openMaintenance(): void {
        void this.router.navigateByUrl('/settings/maintenance');
    }

    goBack(): void {
        void this.router.navigateByUrl('/');
    }
}