
"use client";

import type { ActivityLogEntry } from '@/types';
import { guardedFetch } from '@/lib/client-rate-limit';
import { useUserProfile } from './useUserProfile';
import { isDemoVisitor, storageKeyFor } from '@/lib/demo';
import { reloadIfNotOurs } from '@/lib/storage-owner';
import { mergeServerRecords } from '@/lib/server-merge';
import { toast } from './use-toast';
import { useCallback, useEffect, useMemo, useRef, useState, createContext, useContext, ReactNode } from 'react';

const ACTIVITY_LOG_KEY = 'aiTeleSuiteActivityLog';
// The demo keeps its own copy of the log, filled with sample calls by demo-seed.js.
const activityLogKey = () => storageKeyFor(ACTIVITY_LOG_KEY, document.cookie);
export const MAX_ACTIVITIES_TO_STORE = 50;
const SERVER_LIST_LIMIT = 100; // what GET /api/activity-log returns at most
const SERVER_BATCH_LIMIT = 50; // what POST accepts at once
const MODULES_WITH_FULL_DETAILS = new Set([
    'AI Voice Sales Agent',
    'Browser Voice Agent',
    'AI Voice Support Agent',
]);

// Helper to remove large, non-essential data from details before saving to localStorage
const stripLargePayloads = (details: ActivityLogEntry['details']): ActivityLogEntry['details'] => {
    if (typeof details !== 'object' || details === null) {
        return details;
    }

    const newDetails: Record<string, unknown> = { ...(details as Record<string, unknown>) };

    // The activity log should not store the full audio data URI.
    if ('audioDataUri' in newDetails) {
        delete newDetails.audioDataUri;
    }
    
    // For voice agent calls, do not store the full conversation history.
    if ('fullConversation' in newDetails) {
        delete newDetails.fullConversation;
    }

    // For material generation, the content can be huge. We store the input and title.
    if (typeof newDetails.materialOutput === 'object' && newDetails.materialOutput !== null && 'sections' in newDetails.materialOutput) {
        const materialOutput = newDetails.materialOutput as Record<string, unknown>;
        const sections = Array.isArray(materialOutput.sections) ? materialOutput.sections : [];
        newDetails.materialOutput = {
            deckTitle: materialOutput.deckTitle,
            sections: [{ title: `(Content for ${sections.length} sections is not stored in log)`, content: "" }]
        };
    }

    return newDetails;
};

const sanitizeDetailsForModule = (module: string, details: ActivityLogEntry['details']) =>
    MODULES_WITH_FULL_DETAILS.has(module) ? details : stripLargePayloads(details);

const NOT_SAVED = {
  variant: 'destructive' as const,
  title: 'Not saved to your account',
  description: 'The server could not be reached. This is still in this browser, but other devices will not show it.',
};

interface ActivityLogContextType {
  activities: ActivityLogEntry[];
  logActivity: (activityPayload: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>) => string;
  logBatchActivities: (activityPayloads: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>[]) => void;
  updateActivity: (activityId: string, updatedDetails: Partial<ActivityLogEntry['details']>) => Promise<boolean>;
  deleteActivities: (activityIds: string[]) => void;
  setActivities: React.Dispatch<React.SetStateAction<ActivityLogEntry[]>>;
}

const ActivityLogContext = createContext<ActivityLogContextType | undefined>(undefined);

export const ActivityLogProvider = ({ children }: { children: ReactNode }) => {
    const [activities, setActivities] = useState<ActivityLogEntry[]>([]);
    const [localStorageHydrated, setLocalStorageHydrated] = useState(false);
    const { currentProfile } = useUserProfile();
    const activitiesRef = useRef(activities);
    activitiesRef.current = activities;

    // Audio data stays in React memory and the authenticated database, not in
    // browser localStorage (which has small per-origin quotas).
    useEffect(() => {
      try {
        const raw = window.localStorage.getItem(activityLogKey());
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) setActivities(parsed as ActivityLogEntry[]);
        }
      } catch (error) {
        console.warn('Activity log local cache could not be read', error);
      } finally {
        setLocalStorageHydrated(true);
      }
    }, []);

    useEffect(() => {
      if (!localStorageHydrated || reloadIfNotOurs()) return;
      const compact = activities.map((entry) => {
        if (typeof entry.details !== 'object' || entry.details === null) return entry;
        const details = { ...(entry.details as Record<string, unknown>) };
        delete details.fullCallAudioDataUri;
        delete details.audioDataUri;
        return { ...entry, details };
      });
      try {
        window.localStorage.setItem(activityLogKey(), JSON.stringify(compact));
      } catch (error) {
        console.warn('Activity log local cache is full; server records remain authoritative', error);
      }
    }, [activities, localStorageHydrated]);
    const writes = useRef(new Map<string,Promise<void>>());
    const markSynced = useCallback((ids: string[]) => {
      const saved = new Set(ids);
      setActivities((prev) => prev.map((a) => (saved.has(a.id) && !a.synced ? { ...a, synced: true } : a)));
    }, []);
    const recordingFingerprints = useRef(new Map<string,string>());
    const persist = useCallback((entry:ActivityLogEntry) => {
      const previous=writes.current.get(entry.id)||Promise.resolve();
      const next=previous.catch(()=>{}).then(async()=>{
        if (reloadIfNotOurs()) return;
        const details: Record<string, unknown> = entry.details && typeof entry.details === 'object'
          ? { ...(entry.details as Record<string, unknown>) }
          : {};
        const audio = typeof details.fullCallAudioDataUri === 'string' ? details.fullCallAudioDataUri : '';
        const fingerprint = audio ? audio.length + ':' + audio.slice(0,80) + ':' + audio.slice(-80) : '';
        const uploadAudio = Boolean(audio) && recordingFingerprints.current.get(entry.id) !== fingerprint;
        if (audio && !uploadAudio) {
          // The recording has already been persisted separately. Do not upload
          // the same multi-megabyte payload again for later status/score updates.
          delete details.fullCallAudioDataUri;
          details.recordingId = entry.id;
        }
        const payloadEntry = { ...entry, details } as ActivityLogEntry;
        const response=await fetch('/api/activity-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entries:[payloadEntry]})});
        if(!response.ok)throw Error('Activity persistence failed (HTTP '+response.status+')');
        if (uploadAudio) recordingFingerprints.current.set(entry.id, fingerprint);
        markSynced([entry.id]);
      });
      writes.current.set(entry.id,next);
      void next.catch(()=>{if(!isDemoVisitor())toast(NOT_SAVED);}).finally(()=>{if(writes.current.get(entry.id)===next)writes.current.delete(entry.id)});
      return next;
    },[markSynced]);

    // Hydrate enterprise audit trail after the compact local cache has loaded.
    useEffect(() => {
        if (!localStorageHydrated) return;
        let active = true;
        const known = new Set(activitiesRef.current.filter((a) => a.synced).map((a) => a.id));
        guardedFetch('/api/activity-log', { cache: 'no-store' })
            .then(async (res) => (res.ok ? (res.json() as Promise<{ activities?: ActivityLogEntry[] }>) : null))
            .then((data) => {
                if (!active || !data?.activities) return;
                const listed = data.activities;
                const oldest = listed.length < SERVER_LIST_LIMIT ? '' : listed[listed.length - 1].timestamp;
                setActivities((prev) => {
                    return mergeServerRecords(prev, listed, known, (item) => item.timestamp > oldest)
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                        .slice(0, MAX_ACTIVITIES_TO_STORE);
                });
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [setActivities, localStorageHydrated]);

    const logActivity = useCallback((activityPayload: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>): string => {
        const newActivity: ActivityLogEntry = {
            ...activityPayload,
            id: Date.now().toString() + Math.random().toString(36).substring(2,9),
            timestamp: new Date().toISOString(),
            agentName: currentProfile,
            details: sanitizeDetailsForModule(activityPayload.module, activityPayload.details),
        };
        setActivities(prevActivities => {
            const currentItems = prevActivities || [];
            const updatedActivities = [newActivity, ...currentItems];
            return updatedActivities.slice(0, MAX_ACTIVITIES_TO_STORE);
        });
        activitiesRef.current=[newActivity,...(activitiesRef.current||[])].slice(0,MAX_ACTIVITIES_TO_STORE);
        void persist(newActivity).catch(()=>{});
        return newActivity.id;
    }, [setActivities, currentProfile, persist]);

    const logBatchActivities = useCallback((activityPayloads: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>[]) => {
        if (!activityPayloads || activityPayloads.length === 0) {
            return;
        }
        const newActivities: ActivityLogEntry[] = activityPayloads.map(payload => {
            return {
                ...payload,
                id: Date.now().toString() + Math.random().toString(36).substring(2,9),
                timestamp: new Date().toISOString(),
                agentName: currentProfile,
                details: sanitizeDetailsForModule(payload.module, payload.details),
            };
        });

        setActivities(prevActivities => {
            const currentItems = prevActivities || [];
            const updatedActivities = [...[...newActivities].reverse(), ...currentItems];
            return updatedActivities.slice(0, MAX_ACTIVITIES_TO_STORE);
        });
        if (isDemoVisitor()) return;
        for (let i = 0; i < newActivities.length; i += SERVER_BATCH_LIMIT) {
            const entries = newActivities.slice(i, i + SERVER_BATCH_LIMIT);
            const write = (async () => {
                if (reloadIfNotOurs()) return;
                const res = await fetch('/api/activity-log', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ entries }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                markSynced(entries.map((e) => e.id));
            })();
            // Tracked, so that deleting or updating one of these waits for it.
            for (const e of entries) writes.current.set(e.id, write);
            write.catch(() => toast(NOT_SAVED)).finally(() => {
                for (const e of entries) if (writes.current.get(e.id) === write) writes.current.delete(e.id);
            });
        }
    }, [setActivities, currentProfile, markSynced]);
    
    const updateActivity = useCallback(async (activityId: string, updatedDetails: Partial<ActivityLogEntry['details']>): Promise<boolean> => {
        const original=(activitiesRef.current||[]).find(a=>a.id===activityId);
        if(!original)return false;
        const baseDetails = typeof original.details === 'object' && original.details !== null ? original.details : {};
        const patchDetails = typeof updatedDetails === 'object' && updatedDetails !== null ? updatedDetails : {};
        const entry={...original,details:sanitizeDetailsForModule(original.module,{...baseDetails,...patchDetails})};
        activitiesRef.current=(activitiesRef.current||[]).map(a=>a.id===activityId?entry:a);
        setActivities(prev=>(prev||[]).map(a=>a.id===activityId?entry:a));
        try {
          await persist(entry);
          return true;
        } catch {
          return false;
        }
    }, [setActivities,persist]);

    const deleteActivities = useCallback((activityIds: string[]) => {
      setActivities(prev => (prev || []).filter(activity => !activityIds.includes(activity.id)));
      if (isDemoVisitor() || reloadIfNotOurs()) return;
      // Without this the server's copy brings them back on the next load.
      void (async () => {
        await Promise.allSettled(activityIds.map((id) => writes.current.get(id)));
        for (let i = 0; i < activityIds.length; i += 100) {
          const res = await fetch('/api/activity-log', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: activityIds.slice(i, i + 100) }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
        }
      })().catch(() => toast({
        variant: 'destructive',
        title: 'Not deleted from your account',
        description: 'The server could not be reached, so these will be back when you reload. Please try again.',
      }));
    }, [setActivities]);


    // Older versions saved a second copy of every scored call as a voice call,
    // so averages counted it twice. The scoring report itself is the record.
    const visible = useMemo(() => activities.filter((a) =>
      !(a.details as { backfilledFromActivityId?: string } | null | undefined)?.backfilledFromActivityId), [activities]);
    const value = { activities: visible, logActivity, logBatchActivities, updateActivity, deleteActivities, setActivities };
    
    return <ActivityLogContext.Provider value={value}>{children}</ActivityLogContext.Provider>;
};


export const useActivityLogger = (): ActivityLogContextType => {
  const context = useContext(ActivityLogContext);
  if (context === undefined) {
    throw new Error('useActivityLogger must be used within an ActivityLogProvider');
  }
  return context;
};
