import React, { useState, useEffect } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

const Appearance = () => {
    const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');

    useEffect(() => {
        const root = document.documentElement;
        if (theme === 'system') {
            const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            root.setAttribute('data-theme', systemPrefersDark ? 'dark' : 'light');
        } else {
            root.setAttribute('data-theme', theme);
        }
        localStorage.setItem('theme', theme);
    }, [theme]);

    const themes = [
        { id: 'dark', name: 'Dark', icon: <Moon className="w-5 h-5" /> },
        { id: 'light', name: 'Light', icon: <Sun className="w-5 h-5" /> },
        { id: 'system', name: 'System', icon: <Monitor className="w-5 h-5" /> }
    ];

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div>
                <h3 className="text-xl font-bold text-theme-text-primary mb-2">Appearance Settings</h3>
                <p className="text-sm text-theme-text-muted">
                    Customize the look and feel of the CodeSarthi workspace.
                </p>
            </div>

            <div className="bg-theme-bg-secondary border border-theme-border-primary/10 rounded-2xl p-6 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-theme-border-primary/20 to-transparent" />
                
                <h4 className="text-sm font-bold text-theme-text-primary uppercase tracking-wider mb-6">Theme Preference</h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {themes.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTheme(t.id)}
                            className={`flex flex-col items-center justify-center p-6 rounded-xl border-2 transition-all duration-300 ${
                                theme === t.id 
                                    ? 'border-theme-border-primary bg-theme-border-primary/5 text-theme-text-primary shadow-lg scale-[1.02]' 
                                    : 'border-transparent bg-theme-bg-tertiary text-theme-text-muted hover:bg-theme-border-primary/5 hover:text-theme-text-secondary hover:scale-[1.01]'
                            }`}
                        >
                            <div className={`p-4 rounded-full mb-3 transition-colors ${theme === t.id ? 'bg-theme-bg-primary shadow-inner text-theme-text-primary' : 'bg-theme-bg-secondary text-theme-text-muted'}`}>
                                {t.icon}
                            </div>
                            <span className="font-bold">{t.name}</span>
                        </button>
                    ))}
                </div>
                
                <div className="mt-6 p-4 rounded-xl bg-theme-accent-blue/10 border border-theme-accent-blue/20">
                    <p className="text-sm text-theme-text-primary flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-theme-accent-blue animate-pulse block" />
                        Theme toggling automatically scales across the entire platform in real-time.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Appearance;