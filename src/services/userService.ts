import {
    get,
    limitToLast,
    orderByChild,
    push,
    query,
    ref,
    serverTimestamp,
    set,
} from 'firebase/database';
import { rtdb } from '../config/firebase';
import { QuizResult } from '../context/SessionContext';

export const userService = {
    /**
     * Saves a quiz result to the signed-in user's Firebase Realtime Database history.
     */
    async saveQuizResult(userId: string, result: Omit<QuizResult, 'id' | 'date'>) {
        try {
            const resultsRef = ref(rtdb, `users/${userId}/results`);
            const newResultRef = push(resultsRef);
            await set(newResultRef, {
                score: result.score,
                total: result.total,
                mode: result.mode,
                date: serverTimestamp(),
            });
        } catch (error) {
            console.error('Error saving quiz result to Realtime Database:', error);
            throw error;
        }
    },

    /**
     * Fetches the latest quiz results for a user from Firebase Realtime Database.
     */
    async getQuizHistory(userId: string): Promise<QuizResult[]> {
        try {
            const resultsQuery = query(
                ref(rtdb, `users/${userId}/results`),
                orderByChild('date'),
                limitToLast(50),
            );
            const snapshot = await get(resultsQuery);

            if (!snapshot.exists()) {
                return [];
            }

            const results: QuizResult[] = [];
            snapshot.forEach((childSnapshot) => {
                const data = childSnapshot.val();
                results.push({
                    id: childSnapshot.key || String(results.length),
                    score: data.score,
                    total: data.total,
                    mode: data.mode,
                    date: typeof data.date === 'number' ? new Date(data.date) : new Date(data.date),
                });
            });

            // orderByChild('date') + limitToLast(50) returns ascending order; reverse for newest first.
            return results.reverse();
        } catch (error) {
            console.error('Error fetching quiz history from Realtime Database:', error);
            throw error;
        }
    }
};
