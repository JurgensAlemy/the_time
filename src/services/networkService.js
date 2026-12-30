import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';

export async function isNetworkConnected() {
    if (Capacitor.isNativePlatform()) {
        const status = await Network.getStatus();

        return status.connected;
    }

    return navigator.onLine;
}

export function subscribeToNetwork(callback) {
    let active = true;
    let nativeListener = null;
    let revision = 0;
    let lastConnected = null;

    function notify(connected) {
        revision++;

        if (!active || lastConnected === connected) {
            return;
        }

        lastConnected = connected;
        callback(connected);
    }

    function handleBrowserConnection() {
        notify(navigator.onLine);
    }

    async function initialize() {
        try {
            if (Capacitor.isNativePlatform()) {
                const listener = await Network.addListener(
                    'networkStatusChange',
                    status => {
                        notify(status.connected);
                    }
                );

                if (!active) {
                    await listener.remove();
                    return;
                }

                nativeListener = listener;
            } else {
                window.addEventListener(
                    'online',
                    handleBrowserConnection
                );

                window.addEventListener(
                    'offline',
                    handleBrowserConnection
                );
            }

            const currentRevision = revision;
            const connected = await isNetworkConnected();

            if (active && revision === currentRevision) {
                notify(connected);
            }

        } catch (error) {
            console.error(
                'No se pudo consultar la conectividad:',
                error
            );
        }
    }

    void initialize();

    return () => {
        active = false;

        window.removeEventListener(
            'online',
            handleBrowserConnection
        );

        window.removeEventListener(
            'offline',
            handleBrowserConnection
        );

        if (nativeListener) {
            void nativeListener.remove();
        }
    };
}