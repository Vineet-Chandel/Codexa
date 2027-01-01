import { useState, useEffect, useCallback } from 'react';

const PREFS_KEY = 'shastraPreferences';

const defaultPreferences = {
    language: 'english',
    voiceSpeed: 1.0,
    autoPlay: false,
};

export const useShastraPreferences = () => {
    const [preferences, setPreferences] = useState(() => {
        try {
            const saved = localStorage.getItem(PREFS_KEY);
            return saved ? { ...defaultPreferences, ...JSON.parse(saved) } : defaultPreferences;
        } catch (error) {
            console.error('Failed to parse Shastra preferences:', error);
            return defaultPreferences;
        }
    });

    useEffect(() => {
        const handleStorageChange = () => {
            try {
                const saved = localStorage.getItem(PREFS_KEY);
                if (saved) {
                    setPreferences({ ...defaultPreferences, ...JSON.parse(saved) });
                }
            } catch (error) {
                console.error('Failed to sync preferences:', error);
            }
        };

        window.addEventListener('shastra-prefs-updated', handleStorageChange);
        window.addEventListener('storage', handleStorageChange); // Also sync across browser tabs

        return () => {
            window.removeEventListener('shastra-prefs-updated', handleStorageChange);
            window.removeEventListener('storage', handleStorageChange);
        };
    }, []);

    const updatePreference = useCallback((key, value) => {
        setPreferences((prev) => {
            const newPrefs = { ...prev, [key]: value };
            try {
                localStorage.setItem(PREFS_KEY, JSON.stringify(newPrefs));
                // Dispatch event so other components using this hook instantly re-render with new settings
                window.dispatchEvent(new Event('shastra-prefs-updated'));
            } catch (error) {
                console.error('Failed to save Shastra preferences:', error);
            }
            return newPrefs;
        });
    }, []);

    return {
        preferences,
        updatePreference
    };
};
