
"use client";

import type { ActivityLogEntry } from '@/types';
import { guardedFetch } from '@/lib/client-rate-limit';
import { useLocalStorage } from './use-local-storage';
import { useUserProfile } from './useUserProfile';
import { useCallback, useEffect, useRef, createContext, useContext, ReactNode } from 'react';

const ACTIVITY_LOG_KEY = 'aiTeleSuiteActivityLog';
export const MAX_ACTIVITIES_TO_STORE = 50;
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

interface ActivityLogContextType {
  activities: ActivityLogEntry[];
  logActivity: (activityPayload: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>) => string;
  logBatchActivities: (activityPayloads: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'agentName'>[]) => void;
  updateActivity: (activityId: string, updatedDetails: Partial<ActivityLogEntry['details']>) => void;
  deleteActivities: (activityIds: string[]) => void;
  clearAllActivities: () => void;
  setActivities: React.Dispatch<React.SetStateAction<ActivityLogEntry[]>>;
}

const ActivityLogContext = createContext<ActivityLogContextType | undefined>(undefined);

export const ActivityLogProvider = ({ children }: { children: ReactNode }) => {
    const [activities, setActivities] = useLocalStorage<ActivityLogEntry[]>(ACTIVITY_LOG_KEY, []);
    const { currentProfile } = useUserProfile();
    const activitiesRef = useRef(activities);
    activitiesRef.current = activities;
    const writes = useRef(new Map<string,Promise<void>>());
    const persist = useCallback((entry:ActivityLogEntry) => {
      const previous=writes.current.get(entry.id)||Promise.resolve();
      const next=previous.catch(()=>{}).then(async()=>{
        const response=await fetch('/api/activity-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entries:[entry]})});
        if(!response.ok)throw Error('Activity persistence failed (HTTP '+response.status+')');
      });
      writes.current.set(entry.id,next);
      void next.catch(()=>{window.dispatchEvent(new CustomEvent('ats-activity-save-error',{detail:{id:entry.id}}));}).finally(()=>{if(writes.current.get(entry.id)===next)writes.current.delete(entry.id)});
      return next;
    },[]);

    // Hydrate enterprise audit trail from Postgres /api/activity-log
    useEffect(() => {
        let active = true;
        guardedFetch('/api/activity-log', { cache: 'no-store' })
            .then(async (res) => (res.ok ? (res.json() as Promise<{ activities?: ActivityLogEntry[] }>) : null))
            .then((data) => {
                if (!active || !data?.activities || data.activities.length === 0) return;
                setActivities((prev) => {
                    const map = new Map<string, ActivityLogEntry>();
                    for (const item of prev || []) map.set(item.id, item);
                    for (const item of data.activities!) map.set(item.id, item);
                    return Array.from(map.values())
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                        .slice(0, MAX_ACTIVITIES_TO_STORE);
                });
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [setActivities]);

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
            const detailFileName = typeof payload.details === 'object' && payload.details !== null && 'fileName' in payload.details && typeof (payload.details as { fileName?: unknown }).fileName === 'string'
                ? (payload.details as { fileName: string }).fileName
                : undefined;
            return {
                ...payload,
                id: Date.now().toString() + Math.random().toString(36).substring(2,9) + (detailFileName || payload.module),
                timestamp: new Date().toISOString(),
                agentName: currentProfile,
                details: sanitizeDetailsForModule(payload.module, payload.details),
            };
        });

        setActivities(prevActivities => {
            const currentItems = prevActivities || [];
            const updatedActivities = [...newActivities.reverse(), ...currentItems];
            return updatedActivities.slice(0, MAX_ACTIVITIES_TO_STORE);
        });
        void fetch('/api/activity-log', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entries: newActivities }),
        }).catch(() => undefined);
    }, [setActivities, currentProfile]);
    
    const updateActivity = useCallback((activityId: string, updatedDetails: Partial<ActivityLogEntry['details']>) => {
        const original=(activitiesRef.current||[]).find(a=>a.id===activityId);
        if(!original)return;
        const baseDetails = typeof original.details === 'object' && original.details !== null ? original.details : {};
        const patchDetails = typeof updatedDetails === 'object' && updatedDetails !== null ? updatedDetails : {};
        const entry={...original,details:sanitizeDetailsForModule(original.module,{...baseDetails,...patchDetails})};
        activitiesRef.current=(activitiesRef.current||[]).map(a=>a.id===activityId?entry:a);
        setActivities(prev=>(prev||[]).map(a=>a.id===activityId?entry:a));
        void persist(entry).catch(()=>{});
    }, [setActivities,persist]);

    const deleteActivities = useCallback((activityIds: string[]) => {
      setActivities(prev => (prev || []).filter(activity => !activityIds.includes(activity.id)));
    }, [setActivities]);

    const clearAllActivities = useCallback(() => {
      setActivities([]);
    }, [setActivities]);

    const value = { activities: activities || [], logActivity, logBatchActivities, updateActivity, deleteActivities, clearAllActivities, setActivities };
    
    return <ActivityLogContext.Provider value={value}>{children}</ActivityLogContext.Provider>;
};


export const useActivityLogger = (): ActivityLogContextType => {
  const context = useContext(ActivityLogContext);
  if (context === undefined) {
    throw new Error('useActivityLogger must be used within an ActivityLogProvider');
  }
  return context;
};
