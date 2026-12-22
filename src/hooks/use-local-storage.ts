"use client";

import { useState, useEffect, useCallback, type Dispatch, type SetStateAction, useRef } from 'react';
import { storageKeyFor } from '@/lib/demo';
import { reloadIfNotOurs } from '../lib/storage-owner.ts';

type SetValue<T> = Dispatch<SetStateAction<T>>;

// --- Save Queue Implementation ---
// This queue ensures that writes to localStorage happen one at a time, preventing race conditions.
const saveQueue: (() => Promise<void>)[] = [];
let isProcessingQueue = false;

async function processSaveQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;

  while (saveQueue.length > 0) {
    const saveTask = saveQueue.shift();
    if (saveTask) {
      try {
        await saveTask();
      } catch (error) {
        console.error("Error processing save queue task:", error);
      }
    }
  }
  isProcessingQueue = false;
}

function addToSaveQueue(saveFunction: () => Promise<void>) {
  saveQueue.push(saveFunction);
  if (!isProcessingQueue) {
    processSaveQueue();
  }
}
// --- End Save Queue Implementation ---


export function useLocalStorage<T>(logicalKey: string, initialValueProp: T | (() => T)): [T, SetValue<T>] {
    // A demo visitor gets a separate copy of every key, so the demo never reads,
    // changes or deletes real work stored in this browser. Decided once per mount:
    // entering or leaving the demo is always a full page load.
    const [key] = useState(() => storageKeyFor(logicalKey, typeof document === 'undefined' ? '' : document.cookie));
    const [storedValue, setStoredValue] = useState<T>(() => {
        if (typeof window === 'undefined') {
            return typeof initialValueProp === 'function' ? (initialValueProp as () => T)() : initialValueProp;
        }
        try {
            const item = window.localStorage.getItem(key);
            return item ? JSON.parse(item) : (typeof initialValueProp === 'function' ? (initialValueProp as () => T)() : initialValueProp);
        } catch (error) {
            console.error(`Error reading localStorage key “${key}”:`, error);
            return typeof initialValueProp === 'function' ? (initialValueProp as () => T)() : initialValueProp;
        }
    });

    // Keep the dispatch stable. Providers depend on it for one-time hydration;
    // tying its identity to storedValue turns a hydration write into a new fetch.
    const latestValue = useRef(storedValue);
    const isMounted = useRef(false);

    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    // The setter must keep ONE identity for the life of the hook. Consumers put it in
    // effect dependency lists (ProductProvider, KnowledgeBaseProvider, ActivityLogProvider);
    // when it closed over storedValue its identity changed on every value change, so each
    // hydration effect re-ran, fetched again, set state again and looped - 28k requests a
    // day from a single open tab. The latest value comes from a ref instead.
    const valueRef = useRef(storedValue);
    valueRef.current = storedValue;

    const setValue: SetValue<T> = useCallback(value => {
        // A tab that started in the demo and is no longer in it (someone signed in
        // from another tab) must not save: it would write into the demo's copy,
        // which is deleted. Reload onto real storage instead.
        if (typeof document !== 'undefined' && key !== storageKeyFor(logicalKey, document.cookie)) {
            window.location.reload();
            return;
        }
        if (typeof window !== 'undefined' && reloadIfNotOurs()) return;
        try {
            const current = latestValue.current;
            const valueToStore = value instanceof Function ? value(current) : value;
            if (Object.is(current, valueToStore)) return;
            latestValue.current = valueToStore;
            setStoredValue(valueToStore);

            const saveTask = () => new Promise<void>((resolve, reject) => {
                try {
                    if (typeof window !== 'undefined') {
                        window.localStorage.setItem(key, JSON.stringify(valueToStore));
                    }
                    resolve();
                } catch (error) {
                    if (error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
                        console.error(`Error setting localStorage key “${key}”: QUOTA EXCEEDED.`);
                        // Here you might want to dispatch a global event or use a toast to inform the user
                        // that their storage is full.
                    } else {
                        console.error(`Error setting localStorage key “${key}”:`, error);
                    }
                    reject(error);
                }
            });

            addToSaveQueue(saveTask);
        } catch(error) {
            console.error(`Error calculating value to store for key “${key}”:`, error);
        }
    }, [key, logicalKey]);
    
    useEffect(() => {
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === key && e.newValue && isMounted.current) {
                try {
                    const nextValue = JSON.parse(e.newValue) as T;
                    latestValue.current = nextValue;
                    setStoredValue(nextValue);
                } catch(err) {
                    console.error('Error parsing storage update:', err);
                }
            }
        };
        window.addEventListener('storage', handleStorageChange);
        return () => {
            window.removeEventListener('storage', handleStorageChange);
        };
    }, [key]);

    return [storedValue, setValue];
}
