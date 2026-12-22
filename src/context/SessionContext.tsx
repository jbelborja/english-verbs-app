import React, { createContext, useCallback, useContext, useState, ReactNode, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';

export interface QuizResult {
    id: string;
    date: Date;
    score: number;
    total: number;
    mode: 'typed' | 'choice' | 'drag';
}

interface SessionContextType {
    history: QuizResult[];
    addResult: (result: Omit<QuizResult, 'id' | 'date'>) => Promise<void>;
    clearSession: () => void;
    refreshHistory: () => Promise<void>;
    loadingHistory: boolean;
    historyError: string | null;
    saveError: string | null;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

function formatFirebaseError(error: unknown, fallback: string): string {
    if (error && typeof error === 'object') {
        const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
        const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
        if (code || message) {
            return `${fallback} (${code || message})`;
        }
    }
    return fallback;
}

export const SessionProvider = ({ children }: { children: ReactNode }) => {
    const { user } = useAuth();
    const [history, setHistory] = useState<QuizResult[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    const loadHistory = useCallback(async () => {
        if (!user) {
            setHistory([]);
            setHistoryError(null);
            setSaveError(null);
            return;
        }

        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        setLoadingHistory(true);
        setHistoryError(null);

        // Failsafe: stop loading after 8 seconds no matter what
        timeoutId = setTimeout(() => {
            setLoadingHistory((current) => {
                if (current) {
                    console.warn('SessionContext: History loading timed out (8s)');
                    setHistoryError('Tiempo de espera agotado al cargar el historial.');
                }
                return false;
            });
        }, 8000);

        try {
            const onlineHistory = await userService.getQuizHistory(user.uid);
            setHistory(onlineHistory);
        } catch (error) {
            console.error('Failed to load history:', error);
            setHistoryError(formatFirebaseError(error, 'No se pudo cargar el historial'));
        } finally {
            setLoadingHistory(false);
            if (timeoutId) clearTimeout(timeoutId);
        }
    }, [user]);

    // Load history when user changes
    useEffect(() => {
        loadHistory();
    }, [loadHistory]);

    const addResult = async (result: Omit<QuizResult, 'id' | 'date'>) => {
        const newResult: QuizResult = {
            ...result,
            id: Math.random().toString(36).substr(2, 9),
            date: new Date(),
        };

        // Update local state immediately
        setHistory((prev) => [newResult, ...prev]);
        setSaveError(null);

        // Save to Firebase if user is logged in
        if (user) {
            try {
                await userService.saveQuizResult(user.uid, result);
            } catch (error) {
                console.error('Failed to save result to Firebase:', error);
                setSaveError(formatFirebaseError(error, 'No se pudo guardar el resultado en la nube'));
            }
        }
    };

    const clearSession = () => {
        setHistory([]);
        setHistoryError(null);
        setSaveError(null);
    };

    return (
        <SessionContext.Provider
            value={{
                history,
                addResult,
                clearSession,
                refreshHistory: loadHistory,
                loadingHistory,
                historyError,
                saveError,
            }}
        >
            {children}
        </SessionContext.Provider>
    );
};

export const useSession = () => {
    const context = useContext(SessionContext);
    if (context === undefined) {
        throw new Error('useSession must be used within a SessionProvider');
    }
    return context;
};
